"use client";

import { useState } from "react";
import { sso } from "../_proto/snippets";

/** Google and Apple buttons as designed. They open once the API supports them; until then, email works. */
export function SsoButtons() {
  const [note, setNote] = useState(false);
  return (
    <>
      <div onClick={(e) => { if ((e.target as HTMLElement).closest("[data-sso]")) setNote(true); }} dangerouslySetInnerHTML={{ __html: sso }} />
      {note ? <p className="form-notice" role="status" style={{ marginTop: -6, marginBottom: 14 }}>Google and Apple sign-in are coming soon. Use your email for now.</p> : null}
    </>
  );
}
