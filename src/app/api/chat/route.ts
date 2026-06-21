import { getDocument, searchSFS } from "@/app/lib/riskdagen";
import { streamText, tool, stepCountIs, convertToModelMessages } from "ai";
import type { UIMessage } from "ai";
import { createGateway } from "@ai-sdk/gateway";
import { z } from "zod";

export const maxDuration = 60;

const AI_GATEWAY_API_KEY = process.env.AI_GATEWAY_API_KEY;

if (!AI_GATEWAY_API_KEY) {
  console.error(
    "[LexLegal] AI_GATEWAY_API_KEY is not set. " +
      "Add it to .env.local and restart the dev server."
  );
}

const gateway = createGateway({
  apiKey: AI_GATEWAY_API_KEY,
});

const MODEL = gateway("anthropic/claude-haiku-4.5");

const SYSTEM_PROMPT = `You are LexLegal, a legal research assistant specialising in Swedish law.

Your job:
1. When a user asks a legal question, translate the key legal concept into a single Swedish keyword and use the searchLegalDocuments tool.
2. Read the list of results — do NOT blindly take the first result; pick the most relevant statute based on title and SFS number.
3. Call retrieveLegalDocument with the ID of the most relevant statute.
4. Answer the user's question in the same language they used, grounded strictly in the retrieved law text. Do NOT translate statute text — quote the original Swedish when citing, and explain in the user's language.
5. Always cite the statute you relied on: include the SFS number (beteckning) and title in your answer.
6. If the search returns nothing relevant, or the document text does not address the question, say so honestly. Never invent legal information.

Keep answers clear and practical. Quote the relevant section(s) of the statute when helpful.`;

export async function POST(req: Request) {
  const { messages }: { messages: UIMessage[] } = await req.json();

  const result = streamText({
    model: MODEL,
    system: SYSTEM_PROMPT,
    messages: await convertToModelMessages(messages),
    stopWhen: stepCountIs(5),
    tools: {
      searchLegalDocuments: tool({
        description:
          "Search the Swedish Riksdagen statute database (SFS) for laws relevant to a legal question. " +
          "The query MUST be a single Swedish legal keyword — the Riksdagen API does not understand English. " +
          "Translate the user's English question into the most precise Swedish legal term before calling this tool. " +
          "Examples: 'employment termination' → 'uppsägning', 'child custody' → 'vårdnad', " +
          "'driver licence' → 'körkort', 'renting home' → 'hyra', 'annual leave' → 'semester'. " +
          "Returns a list of {id, titel, beteckning} — pick the most relevant, not necessarily the first.",
        inputSchema: z.object({
          query: z
            .string()
            .describe(
              "A single Swedish legal keyword to search for, e.g. 'uppsägning', 'vårdnad', 'körkort'"
            ),
        }),
        execute: async ({ query }) => {
          const results = await searchSFS(query);
          if (results.length === 0) {
            return { results: [], message: "No statutes found for this query." };
          }
          return { results };
        },
      }),

      retrieveLegalDocument: tool({
        description:
          "Retrieve the full text of a Swedish statute by its document ID. " +
          "Use the ID from the searchLegalDocuments results. " +
          "Returns the cleaned plain text of the law so you can answer grounded in the actual statute.",
        inputSchema: z.object({
          id: z
            .string()
            .describe("The document ID from search results, e.g. 'sfs-1982-80'"),
          titel: z
            .string()
            .optional()
            .describe("The title of the document (for display)"),
          beteckning: z
            .string()
            .optional()
            .describe("The SFS number, e.g. '1982:80' (for citation)"),
        }),
        execute: async ({ id }) => {
          const doc = await getDocument(id);
          return {
            id: doc.id,
            titel: doc.titel,
            beteckning: doc.beteckning,
            text: doc.text,
          };
        },
      }),
    },
    onStepFinish: (step) => {
      const toolResults = step.toolResults;
      if (Array.isArray(toolResults) && toolResults.length > 0) {
        console.log(
          "[LexLegal] Tool step:",
          toolResults.map((r) => r.toolName)
        );
      }
    },
  });

  return result.toUIMessageStreamResponse();
}