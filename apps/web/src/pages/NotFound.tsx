import { Link } from "react-router";

export function NotFound() {
  return (
    <div className="container empty-page">
      <p className="eyebrow">404</p>
      <h1>This page doesn’t exist</h1>
      <Link to="/" className="btn">
        Back to practice
      </Link>
    </div>
  );
}
