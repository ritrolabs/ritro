// Keys in a shortcut, pressed one after another in a loop. Motion is off for reduced-motion users.
export default function Keycaps({ keys }: { keys: string[] }) {
  return (
    <span className="keycaps" role="img" aria-label={keys.join(" ")}>
      {keys.map((key, index) => (
        <span key={key} className="keycap" style={{ animationDelay: `${index * 0.18}s` }} aria-hidden>
          {key}
        </span>
      ))}
    </span>
  );
}
