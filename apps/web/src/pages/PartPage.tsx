import { Link, useParams } from "react-router";
import { PARTS, isPartId } from "@roadtoc1/shared";
import { useQuery } from "../lib/api.ts";
import { Icon } from "../components/Icon.tsx";
import { NotFound } from "./NotFound.tsx";

interface ExerciseRow {
  id: number;
  number: number;
  title: string;
  hasKey: number;
  attempts: number;
  best: number | null;
}

export function PartPage() {
  const { part } = useParams();
  const valid = isPartId(part) && PARTS[part].enabled;
  const { data, loading } = useQuery<ExerciseRow[]>(valid ? `/parts/${part}/exercises` : null);
  if (!valid) return <NotFound />;
  const info = PARTS[part];
  const [from, to] = info.questions;

  return (
    <div className="container">
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link to="/">Reading and Use of English</Link>
        <span aria-hidden>/</span>
        <span>Part {info.number}</span>
      </nav>

      <header className="part-header">
        <div>
          <p className="eyebrow">
            {info.section} · Part {info.number}
          </p>
          <h1>{info.name}</h1>
          <p className="lede">{info.focus}</p>
        </div>
        <dl className="facts">
          <div>
            <dt>Questions</dt>
            <dd className="num">
              {from}–{to}
            </dd>
          </div>
          <div>
            <dt>Marks</dt>
            <dd className="num">{info.marksPerItem} per item</dd>
          </div>
          <div>
            <dt>Suggested time</dt>
            <dd className="num">{info.suggestedMinutes} min</dd>
          </div>
        </dl>
      </header>

      {loading ? null : !data?.length ? (
        <div className="empty panel">
          <Icon name="file" size={28} />
          <h2>No exercises yet</h2>
          <p className="muted">
            Attach a PDF with Part {info.number} exercises — and its answer key, if you have it — and they will appear
            here as Exercise 1, 2, 3…
          </p>
          <Link to={`/import?part=${info.id}`} className="btn btn-primary">
            <Icon name="upload" /> Import exercises
          </Link>
        </div>
      ) : (
        <table className="ex-table">
          <thead>
            <tr>
              <th scope="col">Exercise</th>
              <th scope="col">Title</th>
              <th scope="col" className="r hide-sm">
                Attempts
              </th>
              <th scope="col" className="r">
                Best
              </th>
              <th scope="col">
                <span className="visually-hidden">Open</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {data.map((ex) => (
              <tr key={ex.id}>
                <td className="num ex-no">{ex.number}</td>
                <td>
                  {ex.title}
                  {!ex.hasKey && <span className="tag">No answer key</span>}
                </td>
                <td className="num r hide-sm">{ex.attempts}</td>
                <td className="num r">{ex.best === null ? "—" : `${ex.best}%`}</td>
                <td className="r">
                  <Link to={`/exercise/${ex.id}`} className="btn">
                    {ex.attempts ? "Retake" : "Start"}
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
