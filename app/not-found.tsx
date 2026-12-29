import Link from 'next/link';

export default function NotFound() {
  return (
    <>
      <h1>搵唔到呢版</h1>
      <p className="sub">呢個網址唔存在，可能已經搬咗或者打錯咗。</p>
      <Link className="btn btn-primary" href="/">返去首頁</Link>
    </>
  );
}
