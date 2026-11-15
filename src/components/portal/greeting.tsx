"use client";

import { useEffect, useState } from "react";
import { greeting } from "@/lib/format";

/** "Good afternoon, Amina", using the time of day on the person's own device. */
export function Greeting({ name }: { name: string }) {
  const [text, setText] = useState("Welcome");
  useEffect(() => setText(greeting()), []);
  return (
    <>
      {text}, {name}
    </>
  );
}
