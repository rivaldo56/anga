"use client";

import type { GraphicDesignCapability } from "@/lib/graphic-designer/capabilities";

type GraphicDesignAdvancedToolsProps = {
  capabilities: GraphicDesignCapability[];
  action?: (formData: FormData) => void | Promise<void>;
};

export function GraphicDesignAdvancedTools({ capabilities, action }: GraphicDesignAdvancedToolsProps) {
  return <div className="card-grid">
    {capabilities.map((capability) => <form action={action} className="card" key={capability.id}>
      <input name="capabilityId" type="hidden" value={capability.id} />
      <h3>{capability.label}</h3>
      {!capability.available ? <>
        <p className="field-help">{capability.unavailableReason}</p>
        <button className="button secondary" type="button" disabled>Unavailable</button>
      </> : <>
        {capability.estimatedCredits !== undefined ? <p>{capability.estimatedCredits} provider credits</p> : null}
        {capability.estimatedCostUsd !== undefined ? <p>Estimated USD {capability.estimatedCostUsd.toFixed(2)}</p> : null}
        <label>
          <input name="approved" type="checkbox" value="yes" required />
          I approve the estimated provider usage
        </label>
        <div className="button-row">
          <button className="button" name="intent" type="submit" value="start">Approve and start {capability.label}</button>
          <button className="button secondary" type="button" onClick={(event) => {
            if (!action) return;
            const formData = new FormData(event.currentTarget.form ?? undefined);
            formData.set("intent", "cancel");
            void action(formData);
          }}>Cancel {capability.label}</button>
        </div>
      </>}
    </form>)}
  </div>;
}
