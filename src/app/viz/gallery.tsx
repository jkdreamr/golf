import { useEffect } from "react";
import type { Round } from "../../domain/types";
import { routeHref } from "../shell/router";
import { Icon } from "../common";

const destinations = [
  ["Trends", routeHref("game"), "Season Terrain, Putting Profile, Distance Atlas and Miss Compass"],
  ["History", routeHref("journal"), "Round Signature, Round Receipt and Course Passport"],
  ["Courses", routeHref("courses"), "Course Memory"]
];

export function VizGallery({ onInspect }: { onInspect: (round: Round | undefined) => void }) {
  useEffect(() => onInspect(undefined), [onInspect]);
  return <div className="page-content">
    <header className="page-heading"><h1>Find Your Charts</h1></header>
    <nav aria-label="Chart destinations" className="pin-group">
      {destinations.map(([title, href, detail]) => <a className="pin-row" href={href} key={href}>
        <span className="pin-row__copy"><strong>{title}</strong><small>{detail}</small></span>
        <Icon name="chevron" size={16} />
      </a>)}
    </nav>
  </div>;
}
