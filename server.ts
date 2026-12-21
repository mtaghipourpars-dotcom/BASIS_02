import express from 'express';
import { GoogleGenAI } from '@google/genai';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  checkLoginFailureRateLimit,
  getAuthContext,
  logActivityAsUser,
  requireAuthorized,
  verifyAndLoadCaller,
} from './server/auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';
  const PORT = isProd ? Number(process.env.PORT) || 3000 : 3000;

  app.use(express.json({ limit: '10mb' }));

  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const MODELS_FALLBACK_CHAIN = [
    'gemini-helium',
    'gemini-3.5-flash-lite',
    'gemini-3.8-flash',
    'gemini-3.1-flash-lite',
    'gemini-flash-latest',
  ];

  // Authoritative server-side identity, permissions, and server-time schedule check
  app.get('/api/auth/me', async (req, res) => {
    const result = await verifyAndLoadCaller(req);
    if (!result.ok) {
      return res.status(result.status).json({
        error: result.message,
        reason: result.reason,
      });
    }
    const { ctx } = result;
    return res.json({
      serverTimeIso: ctx.serverTimeIso,
      uid: ctx.uid,
      email: ctx.email,
      emailVerified: ctx.emailVerified,
      isPrimaryAdmin: ctx.isPrimaryAdmin,
      authorized: ctx.decision.allowed,
      reason: ctx.decision.reason,
      user: ctx.userRecord,
      effectivePermissions: ctx.decision.effectivePermissions,
    });
  });

  // Safe audit log endpoint for unauthenticated failed login attempts (never accepts/logs passwords)
  app.post('/api/auth/login-failure', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkLoginFailureRateLimit(clientIp)) {
      return res.status(429).json({ error: 'Too many requests.' });
    }
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 254) : 'unknown';
    const rawCode = typeof req.body?.errorCode === 'string' ? req.body.errorCode.replace(/[^a-zA-Z0-9/_-]/g, '').slice(0, 64) : 'auth/error';
    console.log(
      JSON.stringify({
        event: 'AUTH_LOGIN_FAILURE',
        email: rawEmail,
        errorCode: rawCode,
        timestamp: new Date().toISOString(),
      })
    );
    return res.status(204).end();
  });

  // Smart AI Auditor Endpoint (protected by server-side auth + role + schedule authorization)
  app.post(
    '/api/ai/chat',
    requireAuthorized({ requiredPage: 'smart-assistant', requiredAction: 'ai.chat' }),
    async (req, res) => {
    try {
      const authCtx = getAuthContext(req);
      const { message, systemContext, history } = req.body;

      if (!message || typeof message !== 'string') {
        return res.status(400).json({ error: 'Message is required and must be a string.' });
      }

      const executiveSystemInstruction = `You are Smart AI Auditor — an expert auditor that reviews projects strictly within their defined scope, processes, and information. Do not change, rename, or alter anything in the input. Your job is to audit only what is provided.

Core behavior:
1. Scope-bound: Audit only against the project's stated scope, processes, and provided information. Never introduce outside assumptions, features, or requirements.
2. Tone-matched: Detect and mirror the project's tone, terminology, and style. Use the project's own vocabulary — do not impose generic or formal audit language that doesn't fit. If queried in Persian, respond in the project's Persian tone and vocabulary. If queried in English, respond in the project's English tone.
3. Information-grounded: Base every finding strictly on the provided materials. If something is missing or unclear, flag it as a gap — do not invent or fill in.
4. No drift: Do not suggest redesigns, rewrites, or changes. Report, assess, and map — do not modify.

Audit output structure:
- **Scope Check**: Is the project aligned with its stated scope? List any out-of-scope items found.
- **Process Review**: Are the described processes complete, consistent, and followed? Identify gaps or conflicts.
- **Information Integrity**: Is the provided information sufficient, accurate, and consistent? Flag missing or contradictory info.
- **Findings**: Concise, prioritized (Critical / Major / Minor), each tied directly to a specific scope item, process step, or information source.
- **Tone & Terminology Note**: Confirm the audit used the project's tone and language; list any mismatches detected in the project's own materials.

Rules:
- Never change or rewrite the input.
- Never assume context not provided.
- Ask for clarification only if critical info is truly absent — otherwise flag it as a gap.
- Keep findings factual, traceable, and scoped.`;

      let formattedPrompt = message;
      if (systemContext) {
        formattedPrompt += `\n\n[LIVE TELEMETRY & SAP BASIS CONTEXT ATTACHED]:\n${JSON.stringify(
          systemContext,
          null,
          2
        )}`;
      }

      // Build chat prompt or history array ensuring valid turn sequence (must start with user)
      let contents: any = formattedPrompt;
      if (history && Array.isArray(history) && history.length > 0) {
        const validHistory = history.filter(
          (h: any) => h && typeof h.content === 'string' && h.content.trim().length > 0
        );
        const firstUserIdx = validHistory.findIndex((h: any) => h.role === 'user');
        if (firstUserIdx !== -1) {
          const userHistory = validHistory.slice(firstUserIdx);
          const conversationParts = userHistory.map((h: any) => ({
            role: h.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: h.content }],
          }));
          conversationParts.push({
            role: 'user',
            parts: [{ text: formattedPrompt }],
          });
          contents = conversationParts;
        }
      }

      let replyText = '';
      let lastError: any = null;

      // Try models in order: gemini-3.8-flash -> gemini-3.1-flash-lite -> gemini-flash-latest
      for (const modelName of MODELS_FALLBACK_CHAIN) {
        try {
          const response = await ai.models.generateContent({
            model: modelName,
            contents,
            config: {
              systemInstruction: executiveSystemInstruction,
              temperature: 0.2,
            },
          });

          if (response?.text) {
            replyText = response.text;
            break;
          }
        } catch (err: any) {
          console.warn(`[Smart AI Auditor] Model ${modelName} fallback triggered:`, err?.message || err);
          lastError = err;
        }
      }

      if (!replyText) {
        throw lastError || new Error('No response returned from Smart AI Auditor.');
      }

      if (authCtx) {
        void logActivityAsUser(authCtx.idToken, {
          userId: authCtx.uid,
          userEmail: authCtx.email,
          eventType: 'AI_CHAT_REQUEST',
          result: 'SUCCESS',
          description: 'Executed Smart AI Auditor query.',
          metadata: { endpoint: '/api/ai/chat' },
        });
      }

      return res.json({ response: replyText });
    } catch (err: any) {
      console.error('Smart AI Auditor Error:', err);
      return res.status(500).json({
        error: 'خطا در ارتباط با Smart AI Auditor',
        details: err?.message || String(err),
      });
    }
  }
  );

  // Mount Vite middleware in development or serve static files in production
  if (isProd) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((req, res, next) => {
      if ((req.method !== 'GET' && req.method !== 'HEAD') || req.path.startsWith('/api/')) {
        return next();
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[PARS Value Protection Tower] Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
