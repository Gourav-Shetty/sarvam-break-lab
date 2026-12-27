import { createContext, useContext } from "react";
import type { ExperienceAudio } from "./audio";
import type { ExperienceBreak } from "../lib/experience-data";

export interface ExperienceApi {
  audio: ExperienceAudio;
  soundOn: boolean;
  reduce: boolean;
  nowPlaying: string;
  activeSection: string;
  playClip: (url: string, label: string, opts?: { loop?: boolean; volume?: number }) => void;
  playSequence: (urls: string[], labels: string[]) => void;
  stopClip: () => void;
  toggleSound: () => void;
  openFilm: () => void;
  openBreak: (b: ExperienceBreak) => void;
  scrollTo: (id: string) => void;
}

export const ExperienceContext = createContext<ExperienceApi | null>(null);

export function useExperience(): ExperienceApi {
  const value = useContext(ExperienceContext);
  if (!value) throw new Error("useExperience must be used inside ExperienceContext");
  return value;
}
