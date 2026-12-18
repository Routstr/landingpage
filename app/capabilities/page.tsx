import { SiteShell } from "@/components/layout/site-shell";
import { Capabilities } from "@/components/capabilities/Capabilities";
import "@/components/layout/pages.css";
import "./capabilities.css";

/* Capabilities: a short head, then what Routstr can do as a row of names. The one playing stands
   in words with the request that does it, and the light beside them acts it out. */
export default function CapabilitiesPage() {
  return (
    <SiteShell band={false}>
      <section className="pg cp">
        <p className="pg-label">Capabilities</p>
        <h1 className="pg-title">
          <span>
            <i>What Routstr</i>
          </span>{" "}
          <span>
            <i style={{ ["--i" as string]: 1 }}>can do.</i>
          </span>
        </h1>
        <Capabilities />
      </section>
    </SiteShell>
  );
}
