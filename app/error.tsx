'use client';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <div className="page stack"><h1>Could not load this page</h1><button className="button" onClick={reset}>Try again</button></div>;
}
