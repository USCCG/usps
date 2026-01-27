import { EnvelopeGenerator } from "./components/EnvelopeGenerator";
import { EnvelopeTracker } from "./components/EnvelopeTracker";

function App() {
  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,#f8fafc_0%,#e2e8f0_40%,#f1f5f9_100%)] text-slate-900">
      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-6 py-10">
        <header className="rounded-3xl border border-slate-200/70 bg-white/70 p-8 shadow-[0_20px_60px_-40px_rgba(15,23,42,0.6)] backdrop-blur">
          <p className="text-xs uppercase tracking-[0.3em] text-slate-500">
            Envelope Studio
          </p>
          <h1 className="mt-3 text-3xl font-semibold text-slate-900 sm:text-4xl">
            USPS Envelope Generator & Tracker
          </h1>
          <p className="mt-3 max-w-2xl text-sm text-slate-600">
            Address validation, envelope print preview, and IV tracking in one
            place. All state lives inside the two top-level components as
            requested.
          </p>
        </header>

        <div className="grid gap-8 lg:grid-cols-2">
          <EnvelopeGenerator />
          <EnvelopeTracker />
        </div>
      </div>
    </main>
  );
}

export default App;
