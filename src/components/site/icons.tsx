import {
  Atom, Award, BookOpen, Brain, Calculator, Calendar, CheckCircle2, Clock, FileText, FlaskConical, Globe,
  GraduationCap, Heart, Laptop, Leaf, Lightbulb, MessageCircle, Music, Palette, PenLine, Puzzle, Rocket,
  BadgeCheck, Headphones, Home, IndianRupee, Lock, Phone, ShieldCheck, Sparkles, Star, Target, TestTube, ThumbsUp, Trophy, Users, Video,
  type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  book: BookOpen, calculator: Calculator, flask: FlaskConical, atom: Atom, beaker: TestTube, leaf: Leaf,
  globe: Globe, pen: PenLine, lightbulb: Lightbulb, target: Target, users: Users, shield: ShieldCheck,
  video: Video, file: FileText, check: CheckCircle2, calendar: Calendar, graduation: GraduationCap,
  star: Star, heart: Heart, rocket: Rocket, puzzle: Puzzle, clock: Clock, message: MessageCircle,
  award: Award, sparkles: Sparkles, brain: Brain, palette: Palette, music: Music, laptop: Laptop,
  verified: BadgeCheck, trophy: Trophy, "thumbs-up": ThumbsUp, support: Headphones, phone: Phone, lock: Lock, rupee: IndianRupee, home: Home,
};

export function CmsIcon({ name, className }: { name?: string | null; className?: string }) {
  const Icon = ICONS[name ?? ""] ?? Sparkles;
  return <Icon className={className} aria-hidden="true" />;
}

/** Colour sets for subject cards and icon bubbles. */
export const TONES: Record<string, { bg: string; fg: string; ring: string; soft: string }> = {
  blue: { bg: "bg-brand", fg: "text-accent", ring: "ring-accent/15", soft: "bg-accent-soft" },
  teal: { bg: "bg-moss-fill", fg: "text-moss", ring: "ring-moss/15", soft: "bg-moss-soft" },
  purple: { bg: "bg-plum-fill", fg: "text-plum", ring: "ring-plum/15", soft: "bg-plum-soft" },
  yellow: { bg: "bg-gold-deep", fg: "text-gold-ink", ring: "ring-gold/20", soft: "bg-gold-soft" },
  green: { bg: "bg-leaf-fill", fg: "text-leaf", ring: "ring-leaf/15", soft: "bg-leaf-soft" },
  pink: { bg: "bg-rosewood-fill", fg: "text-rosewood", ring: "ring-rosewood/15", soft: "bg-rosewood-soft" },
  orange: { bg: "bg-clay-fill", fg: "text-clay", ring: "ring-clay/15", soft: "bg-clay-soft" },
  sky: { bg: "bg-slateblue-fill", fg: "text-slateblue", ring: "ring-slateblue/15", soft: "bg-slateblue-soft" },
};
export const toneFor = (name?: string | null) => TONES[name ?? ""] ?? TONES.blue;
const ROTATION = ["blue", "yellow", "orange", "pink", "purple", "teal", "sky", "green"];
export const toneAt = (i: number) => TONES[ROTATION[i % ROTATION.length]];
