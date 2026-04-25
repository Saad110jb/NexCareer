import React from "react";
import clsx from "clsx";

export default function Input({ className, leftIcon, ...props }) {
  return (
    <div className={clsx("inputWrap", className)}>
      {leftIcon ? <span className="inputIcon">{leftIcon}</span> : null}
      <input className="input" {...props} />
    </div>
  );
}