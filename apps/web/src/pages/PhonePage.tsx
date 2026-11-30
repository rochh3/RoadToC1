import { useQuery } from "../lib/api.ts";

interface LanInfo {
  enabled: boolean;
  local: boolean;
  url?: string | null;
  pairUrl?: string | null;
  pin?: string;
  qr?: string | null;
}

/** Cómo abrir la app en el móvil (modo `npm run phone`). */
export function PhonePage() {
  const { data, error, loading } = useQuery<LanInfo>("/lan");

  return (
    <div className="container narrow">
      <header className="page-header">
        <p className="eyebrow">Practise anywhere at home</p>
        <h1>Use it on your phone</h1>
        <p className="lede">Your phone opens RoadToC1 from this computer over your home wifi. Your progress is the same on both.</p>
      </header>

      {loading && !data && !error ? null : !data?.enabled ? (
        <section className="panel stat-card phone-steps">
          <h2>Phone mode is off</h2>
          <ol>
            <li>
              In the terminal, stop <code>npm run dev</code> (Ctrl+C) and run <code>npm run phone</code>.
            </li>
            <li>
              Open <a href="http://localhost:5180/phone">localhost:5180/phone</a> on this computer.
            </li>
            <li>Scan the code with your phone. It must be on the same wifi.</li>
          </ol>
        </section>
      ) : !data.local ? (
        <section className="panel stat-card">
          <h2>This phone is connected</h2>
          <p className="muted">Tip: add it to your home screen from the browser menu so it opens like an app.</p>
        </section>
      ) : (
        <section className="panel stat-card phone-card">
          {data.qr ? <div className="phone-qr" aria-label="QR code to open RoadToC1 on your phone" dangerouslySetInnerHTML={{ __html: data.qr }} /> : null}
          <div className="phone-info">
            <p className="eyebrow">Scan with the phone camera</p>
            {data.url ? (
              <>
                <p>Or type this address in the phone's browser:</p>
                <p className="phone-url num">{data.url}</p>
                <p>and enter the code:</p>
                <p className="phone-pin num">{data.pin}</p>
                <p className="muted">You only connect each phone once. The code changes every time you start phone mode.</p>
              </>
            ) : (
              <p className="notice notice-error">This computer does not seem to be on a wifi network.</p>
            )}
          </div>
        </section>
      )}

      <section className="phone-help">
        <h2 className="section-title">If the phone cannot open it</h2>
        <ul className="muted">
          <li>Check that the phone is on the same wifi (not mobile data).</li>
          <li>Windows may block the connection the first time. Allow access in the window that appears, or ask Claude to open port 5180.</li>
          <li>The computer must stay on, with <code>npm run phone</code> running.</li>
        </ul>
      </section>
    </div>
  );
}
