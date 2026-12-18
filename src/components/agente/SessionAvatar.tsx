import { Phone } from "lucide-react";

// Genera un color de avatar estable a partir del session_id — mismo color
// en la lista y en el detalle para la misma conversación.
export function avatarColor(seed: string): string {
  const colors = [
    "#1c3142", "#2d1b4e", "#1b3a2d", "#3d1f00",
    "#1a2d42", "#2a1a3d", "#003333", "#2d1a1a",
  ];
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return colors[h % colors.length];
}

export default function SessionAvatar({
  sessionId,
  name,
  size = 48,
}: {
  sessionId: string;
  name?: string | null;
  size?: number;
}) {
  const letter = (name ?? "").trim().charAt(0).toUpperCase() || "?";
  const bg = avatarColor(sessionId);

  return (
    <div
      className="rounded-full flex items-center justify-center flex-shrink-0 font-bold text-white/80"
      style={{ backgroundColor: bg, width: size, height: size, fontSize: size * 0.4 }}
    >
      {letter === "?" ? <Phone size={size * 0.4} className="text-white/50" /> : letter}
    </div>
  );
}
