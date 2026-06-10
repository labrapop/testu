import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Google GenAI with safety check
let ai: GoogleGenAI | null = null;
if (process.env.GEMINI_API_KEY) {
  try {
    ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
    console.log("Gemini API initialized successfully.");
  } catch (err) {
    console.error("Failed to initialize GoogleGenAI client:", err);
  }
} else {
  console.log("No GEMINI_API_KEY found in process.env. Will fallback to Minecraft AI simulation answers.");
}

// Built-in offline knowledge database for emergency/keyless mode
function getSimulatedResponse(message: string): string {
  const query = message.toLowerCase();
  
  if (query.includes("ip") || query.includes("address") || query.includes("connect") || query.includes("port")) {
    return "🎮 **Prism Network Connection details**:\n- **Java Edition IP**: `play.prismnetwork.fun` (Default Port: `25565`)\n- **Bedrock Edition (Mobile/Console) IP**: `play.prismnetwork.fun` with Port: `25568`.\n\nWe support versions from **1.20 up to the latest version**! See you in-game!";
  }
  if (query.includes("store") || query.includes("buy") || query.includes("purchase") || query.includes("rank") || query.includes("key")) {
    return "🛒 **Prism Network Store Information**:\nWe offer premium ranks (VIP, Elite, Titan, Mythic), Vote Keys, Rare keys, and Game Coins inside our store menu! Click on the **Shop 🛒** or **Store** tab at the top of this website. Ranks provide permanent benefits like exclusive suffixes, custom particle effects, and monthly keys!";
  }
  if (query.includes("vote") || query.includes("free")) {
    return "🎁 **How to Vote & Claim Rewards**:\n1. Open the **Vote Links** tab or type `/votes` in-game.\n2. Submit your username on each voting site list.\n3. Receive instant **Vote Keys**, coins, and power-up scorepoints! Top voters each month win a free permanent Rank!";
  }
  if (query.includes("discord") || query.includes("support")) {
    return "💬 **Discord & Support Community**:\nJoin our vibrant Discord server at [discord.prismnetwork.fun/](https://discord.prismnetwork.fun/). There, you can hang out with thousands of players, open support tickets, find announcement updates, and win exclusive giveaways!";
  }
  if (query.includes("gamemodes") || query.includes("modes") || query.includes("survival") || query.includes("skyblock")) {
    return "⚔️ **Prism Network Gamemodes**:\n- **Lifesteal SMP**: Steal hearts when killing players, or craft resurrection beacons!\n- **OP Factions**: Build bases, wage TNT cannon wars, and dominate the Ftop leaderboard!\n- **Skyblock**: Create your floating empire, complete custom missions, and set up automatic farms.";
  }
  
  return "👋 Greetings, Adventurer! I am **PrisBot**, your premium Prism Network Companion. I can answer common questions about server IP, connection port, available store ranks, dynamic vote links, or client support. How can I assist you today?";
}

// Secure AI chatbot endpoint
app.post("/api/chat", async (req, res) => {
  try {
    const { message, history } = req.body;
    
    if (!message || typeof message !== "string") {
      res.status(400).json({ error: "Message is required and must be a string." });
      return;
    }

    if (!ai) {
      // Return simulated premium offline knowledge base if API key is not present
      const reply = getSimulatedResponse(message);
      res.json({ reply });
      return;
    }

    // Call real Google GenAI SDK safely
    const systemPrompt = `You are "PrisBot", the hyper-premium, friendly, and expert AI Assistant for the Minecraft Server "Prism Network".
Prism Network details:
- Server IP: "play.prismnetwork.fun" (Port for Bedrock/Console players is 25568, Java is standard default).
- Features awesome crossplay support for Java/Bedrock (Mobile, Xbox, PlayStation, Switch).
- Supports version 1.20+.
- Store/Shop offers VIP, Elite, Titan, and Mythic Ranks, rare Keys, and Game Coins. Players can type "/votes" in-game or go to the "Vote" tab.
- Discord Link is: https://discord.prismnetwork.fun/ (For tickets, support, chat, giveaways).
- Gamemodes: Custom Survival, OP Factions, Lifesteal SMP, Skyblock, and bedwars.
- End-of-month top voters win permanent Mythic Ranks worth $50!

Guidance: Be concise, excited, and use epic gaming markdown. ALWAYS answer beautifully with emojis. If someone asks for a topic outside of Prism Network or Minecraft, gently guide them back to Prism.`;

    const chatHistory = history ? history.map((h: any) => ({
      role: h.role === "user" ? "user" : "model",
      parts: [{ text: h.text }]
    })) : [];

    // gemini-3.5-flash is the standard optimized model
    const modelsToTry = ["gemini-3.5-flash", "gemini-flash-latest", "gemini-3.1-flash-lite"];
    let replyText = "";
    const errorLog: any[] = [];

    for (const modelName of modelsToTry) {
      try {
        console.log(`Attempting fast chat generation using model: ${modelName}`);
        
        // Single, optimized, stateless content generation for peak performance
        const response = await ai.models.generateContent({
          model: modelName,
          contents: [
            ...chatHistory,
            { role: "user", parts: [{ text: message }] }
          ],
          config: {
            systemInstruction: systemPrompt,
            temperature: 0.7,
          },
        });

        if (response && response.text) {
          replyText = response.text;
          console.log(`Success on fast dispatch with model: ${modelName}`);
          break;
        }
      } catch (err: any) {
        console.warn(`Model ${modelName} failed or returned error:`, err.message || err);
        errorLog.push({ model: modelName, error: err.message || err });
      }
    }

    if (!replyText) {
      console.warn("All model dispatches failed. Reverting safely to simulated/cached expert response.", errorLog);
      replyText = getSimulatedResponse(message);
    }
    
    res.json({ reply: replyText });
  } catch (error: any) {
    console.error("Error in /api/chat route:", error);
    // Graceful fallback to simulated answer on any credential or runtime error
    const fallbackReply = getSimulatedResponse(req.body.message || "");
    res.json({ reply: fallbackReply, info: "simulated_fallback" });
  }
});

// Configure Vite middleware or static files
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    console.log("Starting server in DEVELOPMENT mode...");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    // Use Vite middleware
    app.use(vite.middlewares);
  } else {
    console.log("Starting server in PRODUCTION mode...");
    const distPath = path.join(process.cwd(), "dist");
    
    // Serve static files
    app.use(express.static(distPath));
    
    // Fallback for single page application routing
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Prism Network Server running at http://localhost:${PORT}`);
  });
}

startServer();
