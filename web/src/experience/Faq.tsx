import { useState } from "react";
import type { ExperienceFaqItem } from "../lib/experience-data";

export function Faq({ items }: { items: ExperienceFaqItem[] }) {
  const [open, setOpen] = useState(0);

  return (
    <section className="xp-faq" id="faq" aria-labelledby="xp-faq-title">
      <p className="xp-eyebrow">[ questions ]</p>
      <h2 id="xp-faq-title" className="xp-h2">
        FAQs<span className="xp-dot">.</span>
      </h2>
      <div className="xp-faq-list">
        {items.map((item, i) => {
          const isOpen = open === i;
          return (
            <div key={item.id} className={`xp-faq-item ${isOpen ? "is-open" : ""}`}>
              <h3 className="xp-faq-h">
                <button
                  type="button"
                  className="xp-faq-q"
                  id={`xp-faq-q-${item.id}`}
                  aria-expanded={isOpen}
                  aria-controls={`xp-faq-a-${item.id}`}
                  onClick={() => setOpen(isOpen ? -1 : i)}
                >
                  <span>{item.q}</span>
                  <span className="xp-faq-fader" aria-hidden="true">
                    <span className="xp-faq-fader-track">
                      <span className="xp-faq-fader-knob" />
                    </span>
                    <span className="xp-faq-meter">
                      <i />
                      <i />
                      <i />
                      <i />
                      <i />
                      <i />
                      <i />
                      <i />
                    </span>
                  </span>
                </button>
              </h3>
              <div
                className="xp-faq-a"
                id={`xp-faq-a-${item.id}`}
                role="region"
                aria-labelledby={`xp-faq-q-${item.id}`}
                inert={!isOpen ? true : undefined}
              >
                <div className="xp-faq-a-inner">
                  <p>{item.a}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
