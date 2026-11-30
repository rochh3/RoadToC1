import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";

import "@fontsource-variable/source-serif-4";
import "@fontsource-variable/source-serif-4/wght-italic.css";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/app.css";
import "./styles/notes.css";
import "./styles/review.css";

import { Layout } from "./components/Layout.tsx";
import { Home } from "./pages/Home.tsx";
import { PartPage } from "./pages/PartPage.tsx";
import { ImportPage } from "./pages/ImportPage.tsx";
import { ProgressPage } from "./pages/ProgressPage.tsx";
import { NotFound } from "./pages/NotFound.tsx";
import { ExercisePage } from "./exam/ExercisePage.tsx";
import { ReviewImportPage } from "./pages/ReviewImportPage.tsx";
import { ScorePage } from "./pages/ScorePage.tsx";
import { MocksPage } from "./pages/MocksPage.tsx";
import { MockRunPage } from "./exam/MockRunPage.tsx";
import { NotesPage } from "./pages/NotesPage.tsx";
import { NotePage } from "./pages/NotePage.tsx";
import { VaultNotePage } from "./pages/VaultNotePage.tsx";
import { ReviewPage } from "./pages/ReviewPage.tsx";
import { DrillPage } from "./pages/DrillPage.tsx";
import { PhonePage } from "./pages/PhonePage.tsx";
import { VocabPage } from "./pages/vocab/VocabPage.tsx";
import { VocabTopicPage } from "./pages/vocab/VocabTopicPage.tsx";
import { VocabCardsPage } from "./pages/vocab/VocabCardsPage.tsx";
import { VocabQuizPage } from "./pages/vocab/VocabQuizPage.tsx";
import "./styles/exam.css";
import "./styles/vocab.css";
import "./styles/mobile.css";
import { applyInitialTheme } from "./lib/theme.ts";

applyInitialTheme();

const router = createBrowserRouter([
  // La pantalla de examen ocupa toda la ventana, sin la cabecera del sitio.
  { path: "/exercise/:id", element: <ExercisePage /> },
  { path: "/mock/:id", element: <MockRunPage /> },
  {
    element: <Layout />,
    children: [
      { path: "/", element: <Home /> },
      { path: "/part/:part", element: <PartPage /> },
      { path: "/import", element: <ImportPage /> },
      { path: "/import/:id", element: <ReviewImportPage /> },
      { path: "/progress", element: <ProgressPage /> },
      { path: "/score", element: <ScorePage /> },
      { path: "/mock", element: <MocksPage /> },
      { path: "/review", element: <ReviewPage /> },
      { path: "/drill/:id", element: <DrillPage /> },
      { path: "/notes", element: <NotesPage /> },
      { path: "/notes/vault", element: <VaultNotePage /> },
      { path: "/notes/:id", element: <NotePage /> },
      { path: "/vocab", element: <VocabPage /> },
      { path: "/vocab/:topic", element: <VocabTopicPage /> },
      { path: "/vocab/:topic/cards", element: <VocabCardsPage /> },
      { path: "/vocab/:topic/quiz/:mode", element: <VocabQuizPage /> },
      { path: "/phone", element: <PhonePage /> },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
