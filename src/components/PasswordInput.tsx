"use client";

import { useState } from "react";

type PasswordInputProps = {
  name: string;
  autoComplete?: string;
  minLength?: number;
  required?: boolean;
};

export function PasswordInput({ name, autoComplete, minLength, required }: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <span className="password-field">
      <input
        name={name}
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        minLength={minLength}
        required={required}
      />
      <button
        type="button"
        className="password-toggle"
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        onClick={() => setVisible((current) => !current)}
      >
        {visible ? "Hide" : "Show"}
      </button>
    </span>
  );
}
