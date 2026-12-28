# CivicAI Frontend

Independent React + Vite + TypeScript frontend application for the **CivicAI** Final Year Project.

> **Standalone Architecture:** This repository contains only the frontend client. No backend, local database, or external host connection is required to run or build this project. When the backend API is ready, set `VITE_API_BASE_URL` in `.env`.

## Technology Stack

- **Core:** React 19, Vite, TypeScript
- **Styling:** Tailwind CSS v4 (`@tailwindcss/vite`)
- **Routing:** React Router (`react-router-dom`)
- **HTTP Client:** Axios (`src/services/api/apiClient.ts`)
- **Animations:** Framer Motion, GSAP
- **Icons & Visualization:** Lucide React, Recharts, Leaflet

## Brand Palette

| Token | Hex |
| --- | --- |
| Maroon | `#530607` |
| Blue | `#0458A9` |
| White | `#FFFFFF` |
| Off-white | `#FAFCFE` |
| Black | `#000000` |
| Charcoal | `#252525` |

Central theme definitions live in `src/styles/theme.ts` and `src/styles/globals.css`.

## Project Structure

```text
src/
  assets/
    images/
    videos/
  components/
    common/
    layout/
    animations/
    cards/
    charts/
    maps/
    ai/
  pages/
    public/
    auth/
    citizen/
    officer/
    admin/
  services/
    api/
  hooks/
  context/
  routes/
  types/
  utils/
  styles/
```

## Getting Started

### Prerequisites

- Node.js (LTS recommended)
- npm

### Installation

```bash
npm install
```

### Environment Setup (Optional for Standalone Mode)

Copy `.env.example` to `.env` when you are ready to point the Axios client to a backend server:

```bash
cp .env.example .env
```

Update `VITE_API_BASE_URL` inside `.env`:

```env
VITE_API_BASE_URL=http://localhost:8000/api/v1
```

### Available Commands

- **Start development server:** `npm run dev`
- **Type-check and create production build:** `npm run build`
- **Lint source files:** `npm run lint`
- **Preview production build:** `npm run preview`
