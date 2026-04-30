# Kith & Kin - Visual Family Tree

A modern, high-performance web application for creating, managing, and sharing interactive family trees. Built with React 19, TypeScript, and powered by Supabase.

## 🎯 Key Features

- **Public Shareability**: Anyone with a link can view the tree in read-only mode without logging in
- **Admin Editing**: Authenticated owners can add, edit, and delete family members and relationships
- **Interactive Visualization**: Pan, zoom, and explore with React Flow graph engine
- **Auto-Layout**: Hierarchical tree layout powered by Dagre that automatically adjusts when relatives are added
- **Profile Management**: Upload images, add dates and biographical information
- **Responsive Design**: Works seamlessly on desktop and tablet devices

## 🛠️ Tech Stack

- **Frontend**: React 19 + TypeScript + Vite
- **Styling**: Tailwind CSS 4
- **Graph Visualization**: React Flow + Dagre
- **Backend**: Supabase (PostgreSQL + Authentication + Storage)
- **Icons**: Lucide React
- **Build**: Single-file SPA for easy deployment

## 📋 Prerequisites

- Node.js 18+ and npm
- A Supabase account (free tier available at [supabase.com](https://supabase.com))

## ⚙️ Setup Instructions

### 1. Clone the Repository

```bash
git clone <repository-url>
cd Family-Tree
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Supabase

#### A. Create a Supabase Project

1. Sign up at [supabase.com](https://supabase.com)
2. Click "New Project"
3. Enter a project name, password, and region
4. Wait for the project to initialize

#### B. Get Your Credentials

1. Go to **Project Settings** → **API**
2. Copy your **Project URL** (base URL only, e.g., `https://xxxxx.supabase.co`)
3. Copy your **anon/public key** under "Project API keys"

#### C. Set Environment Variables

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```

2. Edit `.env` and add your credentials:
   ```env
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your_anon_key_here
   ```

**Important**: Do NOT include `/rest/v1/` or any path in the URL. The Supabase client library handles this automatically.

#### D. Initialize the Database

1. In Supabase console, go to **SQL Editor**
2. Click **"New Query"**
3. Copy and paste the contents of `supabase_schema.sql`
4. Click **"Run"**

This creates:
- `families` table - Container for family trees
- `persons` table - Individual family members
- `relationships` table - Connections between people
- Row-Level Security policies for public read/authenticated write

#### E. Create Storage Bucket (Optional - for profile images)

1. Go to **Storage** in Supabase console
2. Click **"New Bucket"**
3. Name it `family-tree-profiles`
4. Set it to **Public** (for public image URLs)
5. Leave CORS and rate limiting at defaults

### 4. Run Development Server

```bash
npm run dev
```

The app will open at `http://localhost:5173`

### 5. Build for Production

```bash
npm run build
```

Creates `dist/index.html` - a single HTML file ready to deploy anywhere (GitHub Pages, Vercel, Netlify, etc.)

## 🚀 Deployment

### Deploy to GitHub Pages

```bash
npm run build
# Copy dist/index.html to your GitHub Pages repo
```

### Deploy to Vercel

```bash
npm run build
vercel deploy
```

### Deploy to Netlify

```bash
npm run build
netlify deploy --prod --dir dist
```

## 🔐 Security Notes

- The Supabase anon/public key is safe to expose in the frontend
- Row-Level Security (RLS) policies enforce:
  - Anyone can read families and persons (public view)
  - Only authenticated family owners can write/modify
- Store sensitive operations on the backend (future enhancement)

## 📦 Project Structure

```
src/
├── components/
│   ├── FamilyTree.tsx       # Main graph visualization
│   ├── PersonNode.tsx       # Individual tree node component
│   └── PersonModal.tsx      # Add/edit person form
├── lib/
│   └── supabase.ts          # Supabase client & types
├── utils/
│   └── cn.ts                # CSS utility helpers
├── App.tsx                  # Main app container & routing
└── main.tsx                 # React entry point
```

## 🎨 Customization

### Change Colors
Edit colors in `src/App.tsx` and `src/components/FamilyTree.tsx`. Tailwind classes use indigo, red, and zinc colors.

### Change Family Slug
The demo loads 'my-family' by default. In a full implementation, slugs would come from URL routing.

### Modify Demo Data
Edit the `demoPersons` array in `src/App.tsx` to change sample data shown when Supabase isn't configured.

## 🐛 Troubleshooting

### "No API key found in request"
- **Cause**: `VITE_SUPABASE_URL` contains `/rest/v1/` path
- **Fix**: Remove the path, keep only base URL (e.g., `https://xxxxx.supabase.co`)

### Image uploads not working
- **Cause**: Storage bucket not created or not public
- **Fix**: Create `family-tree-profiles` bucket in Supabase Storage as public

### Demo data shows instead of real data
- **Cause**: Environment variables not detected
- **Fix**: Check `.env` file has correct values, restart dev server

### "Failed to load family data" error
- **Cause**: Network timeout or database not initialized
- **Fix**: 
  1. Check database schema with `supabase_schema.sql`
  2. Verify Supabase project is running
  3. Try the Retry button (automatic retry with exponential backoff included)

## 📝 Development Workflow

1. Make changes in `src/`
2. Changes hot-reload automatically
3. Run `npm run build` before committing
4. Single `index.html` file is production-ready

## 🔄 Git Workflow

```bash
git add .
git commit -m "Describe your changes"
git push
```

Note: `.gitignore` is configured to exclude `.env` and `node_modules`.

## 📚 API Types

The app uses TypeScript interfaces for type safety:

```typescript
interface Family {
  id: string;
  name: string;
  slug: string;
  owner_id: string;
  created_at: string;
}

interface Person {
  id: string;
  family_id: string;
  first_name: string;
  last_name: string | null;
  gender: 'M' | 'F' | 'O';
  birth_date: string | null;
  death_date: string | null;
  is_living: boolean;
  bio: string | null;
  profile_image_url: string | null;
}

interface Relationship {
  id: string;
  person_id: string;
  related_person_id: string;
  relationship_type: 'SPOUSE' | 'PARENT';
}
```

## 🤝 Contributing

Contributions welcome! Please ensure:
- TypeScript types are maintained
- Tailwind CSS classes are used for styling
- Changes preserve React 19 compatibility
- New features include error handling

## 📄 License

See LICENSE file for details.