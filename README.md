# Vistara

**Vision-Language System for Transformer-based Agricultural Disease Recognition and Analysis**

*Frontend `v1.11.1` | Backend `v1.7.0`*

Vistara is an AI-powered agricultural intelligence and foliar pathology diagnostic system designed for farmers, agronomists, crop researchers, and agricultural extension officers. It combines multimodal vision-language transformer models, speech-to-text dictation with internal query enhancement, and field-tested agronomic practices to diagnose crop foliage infections, evaluate foliar videos and photos, identify causal pathogens, calculate calibrated severity indices, and formulate dual-track treatment plans in real time.

---

## 1. What is Vistara

Vistara bridges the gap between field-level crop distress and specialized plant pathology expertise. By evaluating high-resolution foliar photography, canopy video footage, voice-dictated field notes, and natural language symptom descriptions, Vistara delivers clinical-grade pathology reports accompanied by immediate, actionable intervention regimens.

### Core Capabilities

- **Multimodal Visual & Video Examination**: Evaluates complex foliar pathology markers across leaf, stem, lesion, and fruit imagery as well as canopy video clips. Detects concentric target rings, angular lesions, water-soaked margins, anthracnose spots, powdery or downy sporulation, rust pustules, and chlorotic halos.
- **Voice Dictation with Live Audio Waveform**: Built-in microphone capture (`MediaRecorder`) with a real-time Web Audio API (`AnalyserNode`) bar visualizer, 2-minute (`02:00`) recording cap, and client-side transcoding to 16 kHz mono 16-bit PCM WAV (`audio/wav`). Transcribed via `microsoft/mai-transcribe-2.5` (showing the user only their transcribed text) and enhanced internally on the backend via `alibaba/qwen3.7-flash` (`medium` reasoning) before reaching the diagnostic model.
- **Taxonomic Pathogen Classification**: Identifies causal pathogens across fungi, bacteria, viruses, oomycetes, nematodes, and abiotic physiological stresses using standard Latin binomial scientific nomenclature (e.g., *Phytophthora infestans*, *Alternaria solani*, *Xanthomonas campestris*).
- **Calibrated Staging & Severity Index**: Quantifies canopy leaf area affected into calibrated severity tiers (Low, Moderate, Severe, Critical) with a realistic diagnostic confidence score.
- **Dual-Track Intervention Regimen**:
  - *Targeted Chemical Countermeasures*: Registered active ingredients (e.g., Chlorothalonil 75% WP, Azoxystrobin, Mancozeb) with exact water dilution dosages per liter, safety intervals, and re-application schedules.
  - *Organic & Biological Alternatives*: Certified bio-control agents (e.g., *Bacillus subtilis*, *Trichoderma harzianum*, cold-pressed neem kernel extract) and cultural prophylactic measures.
- **Adaptive Model Modes**:
  - **Auto**: Automatically chooses the best balance of speed and detail based on prompt complexity and diagnostic needs.
  - **Quick**: Streamlined for fast answers, quick leaf checks, and rapid preliminary scans.
  - **Expert**: Deep reasoning mode engineered for complex crop issues, multi-lesion analysis, and detailed agronomic treatment regimens.
- **Global Multilingual Consultation & Report Translation**: Built-in support for 15 regional and international languages (English, Hindi, Gujarati, Marathi, Bengali, Telugu, Tamil, Kannada, Punjabi, Spanish, French, German, Arabic, Japanese, and Portuguese), plus per-message streaming report translation. The model delivers native-language explanations while strictly preserving Latin binomial taxonomy and English JSON telemetry keys.
- **Multi-Mode Clinical Dialogue & Domain Guardrails**:
  - *Mode 1 (Conversational & Identity)*: Responds naturally to greetings and capability queries without generating unnecessary pathology cards.
  - *Mode 2 (Agronomic Follow-up Q&A)*: Answers specific follow-up questions (application timing, rainfastness, tank-mix compatibility) using active session context.
  - *Mode 3 (Clinical Pathology Examination)*: Produces full structured pathology evaluations when symptomatic foliage or video footage is submitted.
  - *Mode 4 (Strict Agricultural Domain Boundary)*: Automatically declines out-of-scope requests (such as writing code, creative stories, solving math, or general conversation) without generating diagnostic cards.
- **Real-Time Stream Cancellation**: Users can abort in-flight diagnostic or translation streams at any time via the Stop button (`AbortController`), propagating cancellation to the backend SSE loop and AI SDK `abortSignal` while cleanly preserving partial output.
- **Rich GFM Markdown Rendering & Input Safeguards**: Renders headings (`h1`–`h6`), responsive GitHub Flavored Markdown tables, nested lists, blockquotes, and code blocks (`react-markdown` + `remark-gfm`), alongside a 10,000-character prompt limit enforced on both frontend and backend.
- **Persistent Case Workspace & Dynamic Titles**: Full conversation history stored in MongoDB with dynamic AI-generated session titles (`inclusionai/ling-3.0-flash`), chronological case grouping (Today, Yesterday, Previous 7 Days), lazy-loaded dialogue turns, empty-state launch behavior, and contextual header actions (Share and Delete appear only on active sessions; deleting the active chat returns cleanly to the empty state).

---

## 2. The Problem Statement

Plant diseases and foliar infections account for an estimated 20% to 40% of global crop yield loss annually, severely impacting agricultural productivity and food security.

### Key Challenges in the Field

1. **Scarcity of Qualified Agronomists**: Extension officers and crop pathologists are frequently unavailable in remote farming regions, causing critical treatment delays while infections spread across crop canopies.
2. **Diagnostic Misidentification**: Abiotic physiological stress (such as magnesium or potassium deficiencies and salinity scorch) frequently mimics early-stage biotic fungal or viral infections. Misdiagnosis leads to inappropriate, ineffective chemical applications.
3. **Pesticide Overapplication**: Without precise active-ingredient dilution rates and disease staging, growers often resort to broad-spectrum chemical overuse, inducing pathogen resistance, degrading soil microbiomes, and harming beneficial pollinators.
4. **Limitations of Traditional Computer Vision**: Early convolutional neural network (CNN) classifiers produce blunt, single-label outputs (e.g., *"Tomato Early Blight 82%"*) without explanation, clinical reasoning, or actionable farming countermeasures, and cannot answer follow-up questions regarding field application conditions.

Vistara solves these problems by providing an interactive, vision-language diagnostic workspace that delivers thorough agronomic guidance and answers farmer questions conversationally.

---

## 3. System Architecture

The following diagram illustrates the end-to-end architecture of Vistara, from client interface to the vision-language, speech-to-text, and query-enhancement engines and persistent storage layer:

```mermaid
flowchart TD
    subgraph Frontend["Frontend Client (Vite + React 18 + Tailwind v3)"]
        UI["Chatbot Workspace UI"]
        InputDeck["Input Deck (Text, Photo, Video, Voice + AudioWaveform)"]
        AudioUtils["Browser WAV Transcoder (16 kHz Mono PCM)"]
        Sidebar["Chronological Case History, Search & Language Flyout"]
        Header["Header Bar (Model Selector, Theme Toggle & Contextual Actions)"]
        Markdown["MarkdownRenderer (GFM Tables, Headings, Lists) & Report Card"]
        ChatService["ChatService (Axios SSE + AbortController Client)"]
    end

    subgraph ReverseProxy["Vite Dev Server Proxy"]
        Proxy["Proxy: /api -> http://localhost:5000"]
    end

    subgraph Backend["Backend Service (Node.js + Express)"]
        Router["Express API Router (/api/chat, /api/health, /api/users)"]
        Validator["Request Validation (Zod Schemas, Allowlist & 10K Limit)"]
        VoiceService["VoiceTranscriptionService (Size & 2-Min WAV Duration Checks)"]
        DiagService["ChatDiagnosticService (SSE Pipeline & Abort Orchestrator)"]
        AIService["AIService (STT, Query Enhancer, Title, Translation & Streaming)"]
        ContextService["ContextService (In-Memory Session Context)"]
        Parser["ResponseParser (Markdown + JSON Extraction)"]
        HistoryService["ChatHistoryService (Case CRUD & Intelligent Titles)"]
        Prompts["Prompts (leaf, video, translation, title, queryEnhancer)"]
    end

    subgraph ExternalAI["External AI Provider"]
        Gateway["Vercel AI Gateway"]
        STTModel["STT Model (microsoft/mai-transcribe-2.5)"]
        EnhancerModel["Query Enhancer & Translator (alibaba/qwen3.7-flash)"]
        TitleModel["Title Generator (inclusionai/ling-3.0-flash)"]
        VLModel["Multimodal VL Model (xiaomi/mimo-v2.6-flash)"]
    end

    subgraph Database["Database Layer (MongoDB)"]
        MongoDB[(MongoDB Cluster)]
        ChatCollection["chats collection (Indexed by userId, updatedAt)"]
        UserCollection["users collection"]
    end

    InputDeck --> AudioUtils
    AudioUtils --> ChatService
    InputDeck --> UI
    Header --> UI
    Sidebar --> UI
    UI --> ChatService
    ChatService --> Proxy
    Proxy --> Router

    Router --> Validator
    Validator --> VoiceService
    Validator --> DiagService

    VoiceService --> AIService
    DiagService --> ContextService
    DiagService --> HistoryService
    DiagService --> AIService

    AIService --> Prompts
    AIService --> Gateway
    Gateway --> STTModel
    Gateway --> EnhancerModel
    Gateway --> TitleModel
    Gateway --> VLModel
    VLModel -- "Streaming Reasoning (<think>) & Diagnosis Deltas" --> AIService

    AIService --> Parser
    Parser --> DiagService

    DiagService --> HistoryService
    HistoryService --> MongoDB
    MongoDB --- ChatCollection
    MongoDB --- UserCollection

    DiagService -- "Server-Sent Events (SSE: text, thinking, data)" --> ChatService
    ChatService --> Markdown
    ChatService --> UI
```

---

## 4. The Approach

Vistara employs a five-part architectural approach to deliver robust, safe, and actionable agricultural intelligence:

### 1. Multimodal Diagnostic Prompt Engineering & Domain Scope
Specialized system prompts grounded in plant pathology (`leafAnalysis.prompt.ts` and `videoAnalysis.prompt.ts`) guide the vision-language model to inspect lesion morphology, host crop biology, pathogen taxonomy, and visual severity percentages, while Mode 4 strictly declines out-of-scope non-agricultural requests. Multilingual directives adapt responses into the farmer's chosen language while maintaining standardized English JSON schema tags for frontend telemetry.

### 2. Two-Stage Voice Dictation & Internal Query Enhancement
Spoken field notes captured via `MediaRecorder` are transcoded in-browser to 16 kHz mono WAV (`audioUtils.ts`), validated against size (`5 MB`) and duration (`120s`) limits, and transcribed by `microsoft/mai-transcribe-2.5`. Only the raw transcript is displayed to the user in the input box; upon submission, `alibaba/qwen3.7-flash` (`medium` reasoning) cleans disfluencies and structures the spoken symptoms internally for the downstream pathology model while preserving the user's original transcript in chat history.

### 3. Dual-Track Agronomic Countermeasures
Every pathology diagnosis delivers two concurrent treatment pathways:
- **Chemical Control**: Formulated for severe or critical infections requiring immediate curative intervention, detailing active ingredients, concentration percentages, and exact water dilution ratios (e.g., 2.0 g/L).
- **Biological / Organic Alternatives**: Formulated for preventive buffer zones or organic operations, recommending bio-fungicides (*Trichoderma*, *Bacillus* strains) and cultural canopy sanitation.

### 4. Real-Time Streaming, Cancellation & Transparent Reasoning
Using Server-Sent Events (SSE), Vistara streams model completions back to the client in real time. Internal reasoning traces (`<think>` blocks) are routed into a collapsible thought-process panel, and users can cancel active streams cleanly via `AbortController` + backend `res.on('close')` propagation without losing partial output.

### 5. Resilient Persistence & Context Continuity
- Multi-turn context understanding maintains crop and disease context across follow-up queries.
- Complete dialogue turns, specimen images, video metadata, and parsed pathology reports are indexed in MongoDB.
- Sessions receive dynamic AI-generated titles (`inclusionai/ling-3.0-flash`) with deterministic fallback, and deleting an active session cleanly resets the workspace to the empty state.

---

## 5. Local Setup & Installation

### Prerequisites

Ensure you have the following installed on your development workstation:
- **Node.js**: v20+ (v21+ recommended)
- **npm**: v9.0.0 or higher
- **MongoDB**: Community Server v6.0+ running locally on port `27017` (or an active MongoDB Atlas connection URI)
- **Vercel AI Gateway Key**: API key providing access to supported models (`xiaomi/mimo-v2.6-flash`, `alibaba/qwen3.7-flash`, `inclusionai/ling-3.0-flash`, `microsoft/mai-transcribe-2.5`)

---

### Step 1: Clone Repository

```bash
git clone https://github.com/Yash-Prajapati7/Vistara.git
cd "Vistara"
```

---

### Step 2: Configure & Start the Backend

1. Navigate to the backend directory:
   ```bash
   cd backend
   ```

2. Install backend dependencies:
   ```bash
   npm install
   ```

3. Create your environment configuration file:
   ```bash
   cp .env.example .env
   ```

4. Edit `backend/.env` with your credentials:
   ```env
   # Server Configuration
   PORT=5000
   NODE_ENV=development

   # Vercel AI Gateway Configuration
   AI_GATEWAY_API_KEY=your_actual_api_key_here

   # Vision-Language Model Identifier
   AI_MODEL_ID=xiaomi/mimo-v2.6-flash

   # CORS & Upload Limits (Supporting high-res photos, canopy videos, and voice WAVs)
   FRONTEND_ORIGIN=http://localhost:5173
   BODY_LIMIT=50mb

   # MongoDB Connection
   MONGODB_URI=mongodb://127.0.0.1:27017/vistara_diagnostics
   MONGODB_DB_NAME=vistara_diagnostics
   ```

5. Verify TypeScript compilation:
   ```bash
   npm run type-check
   ```

6. Start the backend development server:
   ```bash
   npm run dev
   ```
   *The backend will start listening on `http://localhost:5000` and automatically connect to MongoDB.*

---

### Step 3: Configure & Start the Frontend

1. Open a new terminal and navigate to the frontend directory:
   ```bash
   cd frontend
   ```

2. Install frontend dependencies:
   ```bash
   npm install
   ```

3. Verify production bundle build:
   ```bash
   npm run build
   ```

4. Launch the local Vite development server:
   ```bash
   npm run dev
   ```
   *The frontend will launch at `http://localhost:5173` with automatic API proxying to `http://localhost:5000`.*

---

### Step 4: Verify System Health

1. Open `http://localhost:5173` in your browser.
2. Check backend health in terminal or browser:
   ```bash
   curl http://localhost:5000/api/health
   ```
   Expected response:
   ```json
   {
     "status": "healthy",
     "database": "connected",
     "model": "xiaomi/mimo-v2.6-flash",
     "uptimeSeconds": 12,
     "environment": "development"
   }
   ```

3. Submit a test foliar photograph, upload a canopy video, dictate symptoms via the microphone button, or ask a question (e.g., *"My tomato leaves show circular brown spots with concentric rings"*) to test the diagnostic pipeline.

---

## 6. Project Directory Structure

```
├── .agents/
│   └── AGENTS.md                        # Architecture and frontend design guidelines
├── backend/
│   ├── src/
│   │   ├── config/
│   │   │   └── database.ts              # Resilient MongoDB/Mongoose connection manager
│   │   ├── constants/
│   │   │   ├── dbConstants.ts           # Database collections, fields, and query tokens
│   │   │   ├── modelConfig.ts           # Model IDs, STT/enhancer settings, and safeguards
│   │   │   └── serverStrings.ts         # Centralized API routes, headers, and SSE events
│   │   ├── middleware/
│   │   │   ├── errorHandler.ts          # Global Express error handling middleware
│   │   │   └── requestValidator.ts      # Zod schema validation & input length safeguards
│   │   ├── models/
│   │   │   ├── chatModel.ts             # Mongoose schema for chats, turns, and pathology
│   │   │   └── userModel.ts             # Mongoose schema for agronomist profiles
│   │   ├── prompts/
│   │   │   ├── leafAnalysis.prompt.ts   # Multimodal photo pathology & Mode 4 scope prompt
│   │   │   ├── queryEnhancer.prompt.ts  # Voice transcript cleanup & query structuring prompt
│   │   │   ├── titleGeneration.prompt.ts# Dynamic conversation title generation prompt
│   │   │   ├── translation.prompt.ts    # Multilingual pathology report translation prompt
│   │   │   └── videoAnalysis.prompt.ts  # Multimodal video pathology & scope prompt
│   │   ├── routes/
│   │   │   ├── chatRoutes.ts            # /api/chat streaming, voice, translate, title & CRUD
│   │   │   ├── healthRoutes.ts          # /api/health monitoring endpoint
│   │   │   └── userRoutes.ts            # /api/users profile endpoints
│   │   ├── services/
│   │   │   ├── aiService.ts             # Vercel AI SDK streaming, STT, enhancer & title calls
│   │   │   ├── chatDiagnosticService.ts # SSE pipeline, abort & enhancement orchestration
│   │   │   ├── chatHistoryService.ts    # MongoDB CRUD and intelligent titles
│   │   │   ├── contextService.ts        # In-memory session context cache
│   │   │   ├── responseParser.ts        # Markdown and JSON report extraction
│   │   │   ├── userService.ts           # Agronomist profile management
│   │   │   └── voiceTranscriptionService.ts # Base64 audio validation & STT service
│   │   ├── types/
│   │   │   ├── api.ts                   # API request/response payload contracts
│   │   │   ├── context.ts               # In-memory session context types
│   │   │   ├── database.ts              # Mongoose document & turn types
│   │   │   └── pathology.ts             # Diagnostic & media attachment types
│   │   ├── utils/
│   │   │   └── logger.ts                # Structured logger
│   │   ├── app.ts                       # Express application factory
│   │   └── server.ts                    # Server entry point & graceful shutdown hooks
│   ├── .env.example                     # Backend environment template
│   ├── package.json                     # Backend scripts and dependencies (v1.7.0)
│   └── tsconfig.json                    # Backend TypeScript configuration
├── frontend/
│   ├── public/
│   │   └── favicon.svg                  # High-contrast geometric octagonal network favicon
│   ├── src/
│   │   ├── components/
│   │   │   ├── Chat/
│   │   │   │   ├── ChatHeader.tsx       # Header bar with model selector, theme & session actions
│   │   │   │   ├── EmptyState.tsx       # Editorial welcoming screen with prompt chips
│   │   │   │   ├── MarkdownRenderer.tsx # CommonMark + GFM renderer (tables, headings, lists)
│   │   │   │   ├── MessageItem.tsx      # Chat turn bubble and pathology report card
│   │   │   │   ├── MessageList.tsx      # Auto-scrolling conversation container
│   │   │   │   └── TranslationDropdown.tsx # Per-message language translation popover
│   │   │   ├── InputDeck/
│   │   │   │   ├── AudioWaveform.tsx    # Live Web Audio API bar visualizer & 2-min timer
│   │   │   │   ├── ChatInput.tsx        # Floating input deck with voice, photo & video upload
│   │   │   │   ├── ImagePreview.tsx     # Specimen photo thumbnail chip with dismiss
│   │   │   │   └── VideoPreview.tsx     # Specimen video preview chip with dismiss
│   │   │   ├── Modal/
│   │   │   │   └── DeleteConfirmModal.tsx # Delete confirmation dialog
│   │   │   ├── Sidebar/
│   │   │   │   ├── AccountSection.tsx   # Agronomist profile card & language selector flyout
│   │   │   │   ├── ChatHistory.tsx      # Chronologically grouped session list with delete action
│   │   │   │   ├── SearchBar.tsx        # Real-time case filter with Ctrl+K shortcut
│   │   │   │   └── Sidebar.tsx          # Collapsible drawer wrapper
│   │   │   └── VistaraLogo.tsx          # Pure SVG octagonal geometric network branding
│   │   ├── constants/
│   │   │   └── uiStrings.ts             # Single source of truth for all UI strings & limits
│   │   ├── context/
│   │   │   └── ThemeContext.tsx         # Light/dark mode state provider
│   │   ├── data/
│   │   │   └── mockData.ts              # Offline fallback datasets and suggestion prompts
│   │   ├── services/
│   │   │   └── chatService.ts           # Axios SSE, voice & abort-capable API client
│   │   ├── types/
│   │   │   └── chat.ts                  # Frontend domain & API payload types
│   │   ├── utils/
│   │   │   ├── apiError.ts              # Backend error payload message extractor
│   │   │   └── audioUtils.ts            # Browser WebM-to-WAV (16 kHz mono PCM) transcoder
│   │   ├── App.tsx                      # Root workspace container and state orchestration
│   │   ├── ChatbotUI.tsx                # Workspace shell wrapper
│   │   ├── index.css                    # Tailwind base styles and custom scrollbars
│   │   └── main.tsx                     # React application entry point
│   ├── index.html                       # HTML shell with EB Garamond & Inter webfonts
│   ├── package.json                     # Frontend scripts and dependencies (v1.11.1)
│   ├── tailwind.config.js               # Design tokens (editorial palette & Zinc 900 dark theme)
│   ├── tsconfig.json                    # Frontend TypeScript configuration
│   └── vite.config.ts                   # Vite configuration with /api proxy
├── DESIGN_PLAN.md                       # Engineering roadmap and design system specifications
└── README.md                            # Project documentation
```

---

## 7. Design & Code Standards

- **Zero Emojis**: Emojis are strictly banned across the UI, mock data, button labels, and code comments.
- **Iconography**: Exclusively uses `lucide-react` icons.
- **Vector Branding**: Uses pure SVG octagonal geometric network icons (`VistaraLogo.tsx` and `favicon.svg`) with `currentColor` scaling, avoiding bitmap degradation or background tile artifacts.
- **Typography**: Display headings use **EB Garamond 300** (Light serif, unbolded) for an editorial publication aesthetic; body, navigation, badges, and controls use **Inter**.
- **Tailwind CSS Only**: Styling uses Tailwind CSS utility classes exclusively (including discrete Tailwind height utilities for the live audio waveform bars) without inline style objects.
- **Centralized String Constants & Types**: Hardcoded strings and inline object types are avoided; labels, routes, and constants live in `frontend/src/constants/uiStrings.ts`, `backend/src/constants/serverStrings.ts`, and `backend/src/constants/modelConfig.ts`, with shared interfaces in `frontend/src/types/chat.ts` and `backend/src/types/api.ts`.
- **Refined Theme Aesthetics**: Light and dark mode support with tailored Tailwind CSS tokens. Dark mode uses a clean Zinc 900 (`#18181b`) canvas with `#1f1f23` elevated surfaces for high-contrast, distraction-free clinical review.
