import Link from "next/link";

export default function NotFound() {
  return (
    <div className="wrap narrow page center">
      <div className="nf-code grad">404</div>
      <h1>This loot respawned elsewhere.</h1>
      <p className="muted">The page you're looking for doesn't exist or was moved.</p>
      <Link href="/#shop" className="btn primary">Back to the shop</Link>
    </div>
  );
}
