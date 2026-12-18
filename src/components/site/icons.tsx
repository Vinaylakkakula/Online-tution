import {
  Atom, Award, BookOpen, Brain, Calculator, Calendar, CheckCircle2, Clock, FileText, FlaskConical, Globe,
  GraduationCap, Heart, Laptop, Leaf, Lightbulb, MessageCircle, Music, Palette, PenLine, Puzzle, Rocket,
  ShieldCheck, Sparkles, Star, Target, TestTube, Users, Video, type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  book: BookOpen, calculator: Calculator, flask: FlaskConical, atom: Atom, beaker: TestTube, leaf: Leaf,
  globe: Globe, pen: PenLine, lightbulb: Lightbulb, target: Target, users: Users, shield: ShieldCheck,
  video: Video, file: FileText, check: CheckCircle2, calendar: Calendar, graduation: GraduationCap,
  star: Star, heart: Heart, rocket: Rocket, puzzle: Puzzle, clock: Clock, message: MessageCircle,
  award: Award, sparkles: Sparkles, brain: Brain, palette: Palette, music: Music, laptop: Laptop,
};

export function CmsIcon({ name, className }: { name?: string | null; className?: string }) {
  const Icon = ICONS[name ?? ""] ?? Sparkles;
  return <Icon className={className} aria-hidden="true" />;
}

/** Colour sets for subject cards and icon bubbles. */
export const TONES: Record<string, { bg: string; fg: string; ring: string; soft: string }> = {
  blue: { bg: "bg-[#2453d6]", fg: "text-[#2453d6]", ring: "ring-[#2453d6]/15", soft: "bg-[#eef3ff]" },
  teal: { bg: "bg-[#0f9f8f]", fg: "text-[#0f9f8f]", ring: "ring-[#0f9f8f]/15", soft: "bg-[#e7f8f3]" },
  purple: { bg: "bg-[#6d4ef0]", fg: "text-[#6d4ef0]", ring: "ring-[#6d4ef0]/15", soft: "bg-[#f1edff]" },
  yellow: { bg: "bg-[#e9a800]", fg: "text-[#b37f00]", ring: "ring-[#e9a800]/20", soft: "bg-[#fff7dc]" },
  green: { bg: "bg-[#2f9e44]", fg: "text-[#2b8a3e]", ring: "ring-[#2f9e44]/15", soft: "bg-[#ebfbee]" },
  pink: { bg: "bg-[#d6336c]", fg: "text-[#c2255c]", ring: "ring-[#d6336c]/15", soft: "bg-[#fff0f6]" },
  orange: { bg: "bg-[#f76707]", fg: "text-[#d9480f]", ring: "ring-[#f76707]/15", soft: "bg-[#fff4e6]" },
  sky: { bg: "bg-[#1c9ad6]", fg: "text-[#1c7ed6]", ring: "ring-[#1c9ad6]/15", soft: "bg-[#e9f5ff]" },
};
export const toneFor = (name?: string | null) => TONES[name ?? ""] ?? TONES.blue;
const ROTATION = ["blue", "teal", "purple", "yellow", "pink", "green", "orange", "sky"];
export const toneAt = (i: number) => TONES[ROTATION[i % ROTATION.length]];
