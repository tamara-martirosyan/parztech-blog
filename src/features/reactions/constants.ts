import type { ReactionType } from "@/db/schema";

export const REACTIONS: { type: ReactionType; emoji: string; label: string }[] =
  [
    { type: "love", emoji: "❤️", label: "Հավանեցի" },
    { type: "fire", emoji: "🔥", label: "Կրակ է" },
    { type: "clap", emoji: "👏", label: "Բրավո" },
    { type: "mindblown", emoji: "🤯", label: "Զարմացա" },
    { type: "idea", emoji: "💡", label: "Նոր բան սովորեցի" },
  ];
