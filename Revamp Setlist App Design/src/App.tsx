import { useState, useMemo } from "react";

type Tab = "songs" | "setlists" | "violin";

interface Song {
  id: number;
  title: string;
  artist: string;
  key: string;
  minor: boolean;
  date: string;
}

interface Setlist {
  id: number;
  name: string;
  count: number;
  keys: string[];
}

interface Ragam {
  id: number;
  name: string;
  tradition: "Carnatic";
  system: string;
  ascent: string[];
  descent: string[];
  mood: string;
  time: string;
  notes: string[];
}

const SONGS: Song[] = [
  { id: 1, title: "Aaro Nenjil", artist: "Gowri Lekshmi, Shaan Rahman", key: "F", minor: false, date: "Aug 30" },
  { id: 2, title: "Hareram X Ee Koorinaal", artist: "Dhruvam Band", key: "C", minor: true, date: "Aug 30" },
  { id: 3, title: "Mist Of Capricon", artist: "Agam", key: "D", minor: false, date: "Aug 30" },
  { id: 4, title: "Aigini Nandini", artist: "Unknown Artist", key: "D", minor: false, date: "Aug 30" },
  { id: 5, title: "Humma", artist: "DotWAV", key: "C", minor: false, date: "Aug 30" },
  { id: 6, title: "Rose", artist: "Unknown Artist", key: "E", minor: true, date: "Aug 30" },
  { id: 7, title: "Illahi X Nenjukkul", artist: "Unknown Artist", key: "A", minor: false, date: "Aug 30" },
  { id: 8, title: "Mel mel X Kanaddi", artist: "Unknown Artist", key: "C#", minor: true, date: "Aug 30" },
  { id: 9, title: "Lailakame", artist: "Haricharan", key: "C#", minor: false, date: "Aug 26" },
  { id: 10, title: "Aaradhike", artist: "Sooraj Santhosh, Madhuvanthi Narayan", key: "G", minor: false, date: "Aug 26" },
  { id: 11, title: "Puzhu Pulikal", artist: "Sooraj Santhosh", key: "E", minor: true, date: "Aug 26" },
  { id: 12, title: "Thalli Pogathey", artist: "A.R. Rahman", key: "G", minor: true, date: "Aug 25" },
  { id: 13, title: "KaruKara", artist: "thamarassery-churam", key: "D", minor: true, date: "Aug 24" },
  { id: 14, title: "Puthiya Mugham", artist: "Deepak Dev", key: "G#", minor: true, date: "Aug 24" },
  { id: 15, title: "One", artist: "Thaikkudam", key: "C", minor: true, date: "Aug 23" },
];

const SETLISTS: Setlist[] = [
  { id: 1, name: "Vidyut", count: 13, keys: ["Dm", "C", "G", "F", "Am"] },
  { id: 2, name: "Gig", count: 6, keys: ["C", "G", "D"] },
  { id: 3, name: "August Gig", count: 6, keys: ["Em", "Am", "F"] },
  { id: 4, name: "Ragam", count: 25, keys: ["D", "G", "C", "F", "Am"] },
];

const RAGAMS: Ragam[] = [
  { id: 1, name: "Abheri", tradition: "Carnatic", system: "Janya of 22nd",
    ascent: ["Sa", "Ga₂", "Ma₁", "Pa", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Pa", "Ma₁", "Ga₂", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Pa", "Ni₂"], mood: "Devotional, tender", time: "Any" },
  { id: 2, name: "Abhogi", tradition: "Carnatic", system: "Janya of 22nd",
    ascent: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Da₂", "Ṡa"], descent: ["Ṡa", "Da₂", "Ma₁", "Ga₂", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Da₂"], mood: "Peaceful, light", time: "Any" },
  { id: 3, name: "Ahiri", tradition: "Carnatic", system: "Janya of 15th",
    ascent: ["Sa", "Ri₁", "Ga₃", "Ma₁", "Pa", "Ma₁", "Da₁", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₁", "Pa", "Ma₁", "Ga₃", "Ri₁", "Sa"],
    notes: ["Sa", "Ri₁", "Ga₃", "Ma₁", "Pa", "Da₁", "Ni₂"], mood: "Melancholic, yearning", time: "Any" },
  { id: 4, name: "Amrithavarshini", tradition: "Carnatic", system: "Janya of 65th",
    ascent: ["Sa", "Ri₃", "Ga₃", "Ma₂", "Pa", "Ṡa"], descent: ["Ṡa", "Pa", "Ma₂", "Ga₃", "Ri₃", "Sa"],
    notes: ["Sa", "Ri₃", "Ga₃", "Ma₂", "Pa"], mood: "Rain-invoking, powerful", time: "Any" },
  { id: 5, name: "Ananda Bhairavi", tradition: "Carnatic", system: "Janya of 20th & 28th",
    ascent: ["Sa", "Ga₂", "Ri₂", "Ga₂", "Ma₁", "Pa", "Da₂", "Pa", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₂", "Pa", "Ma₁", "Ga₂", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Pa", "Da₂", "Ni₂"], mood: "Romantic, sweet sorrow", time: "Any" },
  { id: 6, name: "Andolika", tradition: "Carnatic", system: "Janya of 29th",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ṡa"], descent: ["Ṡa", "Da₂", "Pa", "Ma₁", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂"], mood: "Gentle, swaying", time: "Any" },
  { id: 7, name: "Arabhi", tradition: "Carnatic", system: "Janya of 29th",
    ascent: ["Sa", "Ri₂", "Ma₁", "Pa", "Da₂", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ma₁", "Ri₂", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₃"], mood: "Heroic, grand", time: "Any" },
  { id: 8, name: "Asaveri", tradition: "Carnatic", system: "Janya of 20th",
    ascent: ["Sa", "Ri₂", "Ma₁", "Pa", "Da₁", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₁", "Pa", "Ma₁", "Ga₂", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Pa", "Da₁", "Ni₂"], mood: "Melancholic, resigned", time: "Morning" },
  { id: 9, name: "Atana", tradition: "Carnatic", system: "Janya of 29th",
    ascent: ["Sa", "Ri₂", "Ma₁", "Pa", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Pa", "Ma₁", "Ga₃", "Ri₂", "Ma₁", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Ni₃"], mood: "Majestic, valorous", time: "Night" },
  { id: 10, name: "Bageshri", tradition: "Carnatic", system: "Janya of 22nd",
    ascent: ["Sa", "Ga₂", "Ma₁", "Da₂", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₂", "Ma₁", "Ga₂", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Da₂", "Ni₂"], mood: "Romantic longing", time: "Late night" },
  { id: 11, name: "Bahudari", tradition: "Carnatic", system: "Janya of 28th",
    ascent: ["Sa", "Ri₂", "Ma₁", "Pa", "Da₂", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₂", "Pa", "Ma₁", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₂"], mood: "Serene, expansive", time: "Any" },
  { id: 12, name: "Begada", tradition: "Carnatic", system: "Janya of 29th",
    ascent: ["Sa", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₂", "Pa", "Ma₁", "Ga₃", "Ma₁", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₂"], mood: "Regal, joyful", time: "Any" },
  { id: 13, name: "Behag", tradition: "Carnatic", system: "Janya of 29th",
    ascent: ["Sa", "Ga₃", "Ma₁", "Pa", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ma₁", "Ga₃", "Ma₁", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₃"], mood: "Peaceful, devotional", time: "Any" },
  { id: 14, name: "Bhairavi", tradition: "Carnatic", system: "Janya of 20th",
    ascent: ["Sa", "Ri₁", "Ga₂", "Ma₁", "Pa", "Da₁", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₁", "Pa", "Ma₁", "Ga₂", "Ri₁", "Sa"],
    notes: ["Sa", "Ri₁", "Ga₂", "Ma₁", "Pa", "Da₁", "Ni₂"], mood: "Melancholic, tender", time: "Morning" },
  { id: 15, name: "Bhoopalam", tradition: "Carnatic", system: "Janya of 15th",
    ascent: ["Sa", "Ri₁", "Ga₃", "Pa", "Da₁", "Ṡa"], descent: ["Ṡa", "Da₁", "Pa", "Ga₃", "Ri₁", "Sa"],
    notes: ["Sa", "Ri₁", "Ga₃", "Pa", "Da₁"], mood: "Calm, early-morning peace", time: "Dawn" },
  { id: 16, name: "Bilahari", tradition: "Carnatic", system: "Janya of 29th",
    ascent: ["Sa", "Ri₂", "Ga₃", "Pa", "Da₂", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Pa", "Da₂", "Ni₃"], mood: "Joyful, celebratory", time: "Morning" },
  { id: 17, name: "Bowli", tradition: "Carnatic", system: "Janya of 15th",
    ascent: ["Sa", "Ri₁", "Ga₃", "Pa", "Da₁", "Ṡa"], descent: ["Ṡa", "Da₁", "Pa", "Ga₃", "Ri₁", "Sa"],
    notes: ["Sa", "Ri₁", "Ga₃", "Pa", "Da₁"], mood: "Contemplative, dawn-hued", time: "Dawn" },
  { id: 18, name: "Brindavana Saranga", tradition: "Carnatic", system: "Janya of 22nd",
    ascent: ["Sa", "Ri₂", "Ma₁", "Pa", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Pa", "Ma₁", "Ri₂", "Ga₂", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Pa", "Ni₂"], mood: "Playful, forest-like", time: "Noon" },
  { id: 19, name: "Chakravakam", tradition: "Carnatic", system: "16th melakarta",
    ascent: ["Sa", "Ri₁", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₂", "Pa", "Ma₁", "Ga₃", "Ri₁", "Sa"],
    notes: ["Sa", "Ri₁", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₂"], mood: "Devotional, steady", time: "Any" },
  { id: 20, name: "Chala Nattai", tradition: "Carnatic", system: "Janya of 36th",
    ascent: ["Sa", "Ri₃", "Ga₃", "Ma₁", "Pa", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Pa", "Ma₁", "Ga₃", "Ri₃", "Sa"],
    notes: ["Sa", "Ri₃", "Ga₃", "Ma₁", "Pa", "Ni₃"], mood: "Energetic, valorous", time: "Any" },
  { id: 21, name: "Chandrajyoti", tradition: "Carnatic", system: "Janya of 65th",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₂", "Da₂", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Ma₂", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₂", "Da₂", "Ni₃"], mood: "Moonlit, serene", time: "Night" },
  { id: 22, name: "Chandrakauns", tradition: "Carnatic", system: "Pentatonic",
    ascent: ["Sa", "Ga₂", "Ma₁", "Da₁", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₁", "Ma₁", "Ga₂", "Sa"],
    notes: ["Sa", "Ga₂", "Ma₁", "Da₁", "Ni₂"], mood: "Mystical, haunting", time: "Night" },
  { id: 23, name: "Charukesi", tradition: "Carnatic", system: "26th melakarta",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₁", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₁", "Pa", "Ma₁", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₁", "Ni₂"], mood: "Serious, introspective", time: "Any" },
  { id: 24, name: "Darbar", tradition: "Carnatic", system: "Janya of 22nd",
    ascent: ["Sa", "Ri₂", "Ma₁", "Pa", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Pa", "Ma₁", "Ga₂", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Pa", "Ni₂"], mood: "Dignified, court-like", time: "Night" },
  { id: 25, name: "Darbari Kanada", tradition: "Carnatic", system: "Janya of 20th",
    ascent: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Pa", "Da₁", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₁", "Pa", "Ma₁", "Ga₂", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Pa", "Da₁", "Ni₂"], mood: "Grave, majestic", time: "Late night" },
  { id: 26, name: "Desh", tradition: "Carnatic", system: "Janya of 29th",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₂", "Ni₂", "Pa", "Ma₁", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₂"], mood: "Romantic, folk", time: "Evening" },
  { id: 27, name: "Deva Manohari", tradition: "Carnatic", system: "Janya of 29th",
    ascent: ["Sa", "Ri₂", "Ga₃", "Pa", "Da₁", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₁", "Pa", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Pa", "Da₁", "Ni₂"], mood: "Pleasing, divine", time: "Any" },
  { id: 28, name: "Devagandhari", tradition: "Carnatic", system: "Janya of 29th",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₂", "Pa", "Ma₁", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₂"], mood: "Celestial, soothing", time: "Any" },
  { id: 29, name: "Dhanyasi", tradition: "Carnatic", system: "Janya of 20th",
    ascent: ["Sa", "Ga₂", "Ma₁", "Pa", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Pa", "Ma₁", "Ga₂", "Ri₁", "Sa"],
    notes: ["Sa", "Ri₁", "Ga₂", "Ma₁", "Pa", "Ni₂"], mood: "Devotional, sad", time: "Any" },
  { id: 30, name: "Dharmavati", tradition: "Carnatic", system: "59th melakarta",
    ascent: ["Sa", "Ri₂", "Ga₂", "Ma₂", "Pa", "Da₂", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ma₂", "Ga₂", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₂", "Ma₂", "Pa", "Da₂", "Ni₃"], mood: "Righteous, resolute", time: "Any" },
  { id: 31, name: "Dwijavanti", tradition: "Carnatic", system: "Janya of 29th",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₃", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Ni₃", "Da₂", "Pa", "Ma₁", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₃", "Ni₂"], mood: "Sweet, devotional", time: "Any" },
  { id: 32, name: "Gambheera Nattai", tradition: "Carnatic", system: "Janya of 36th",
    ascent: ["Sa", "Ri₃", "Ga₃", "Ma₁", "Pa", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Pa", "Ma₁", "Ga₃", "Ri₃", "Sa"],
    notes: ["Sa", "Ri₃", "Ga₃", "Ma₁", "Pa", "Ni₃"], mood: "Grave, majestic", time: "Any" },
  { id: 33, name: "Ganamoorthi", tradition: "Carnatic", system: "3rd melakarta",
    ascent: ["Sa", "Ri₁", "Ga₁", "Ma₁", "Pa", "Da₁", "Ni₁", "Ṡa"], descent: ["Ṡa", "Ni₁", "Da₁", "Pa", "Ma₁", "Ga₁", "Ri₁", "Sa"],
    notes: ["Sa", "Ri₁", "Ga₁", "Ma₁", "Pa", "Da₁", "Ni₁"], mood: "Solemn, austere", time: "Any" },
  { id: 34, name: "Gowlai", tradition: "Carnatic", system: "Janya of 15th",
    ascent: ["Sa", "Ri₁", "Ma₁", "Pa", "Da₁", "Ṡa"], descent: ["Ṡa", "Da₁", "Pa", "Ma₁", "Ri₁", "Sa"],
    notes: ["Sa", "Ri₁", "Ma₁", "Pa", "Da₁"], mood: "Contemplative, morning", time: "Dawn" },
  { id: 35, name: "Gowri Manohari", tradition: "Carnatic", system: "23rd melakarta",
    ascent: ["Sa", "Ri₂", "Ga₂", "Ma₂", "Pa", "Da₂", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ma₂", "Ga₂", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₂", "Ma₂", "Pa", "Da₂", "Ni₃"], mood: "Pleasing, auspicious", time: "Any" },
  { id: 36, name: "Hamir Kalyani", tradition: "Carnatic", system: "Janya of 65th",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Ma₂", "Pa", "Da₂", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ma₂", "Ma₁", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Ma₂", "Pa", "Da₂", "Ni₃"], mood: "Joyful, expansive", time: "Evening" },
  { id: 37, name: "Hamsadwani", tradition: "Carnatic", system: "Janya of 29th",
    ascent: ["Sa", "Ri₂", "Ga₃", "Pa", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Pa", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Pa", "Ni₃"], mood: "Blissful, auspicious", time: "Any" },
  { id: 38, name: "Hamsanadam", tradition: "Carnatic", system: "Janya of 36th",
    ascent: ["Sa", "Ri₃", "Ga₃", "Ma₂", "Pa", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Pa", "Ma₂", "Ga₃", "Ri₃", "Sa"],
    notes: ["Sa", "Ri₃", "Ga₃", "Ma₂", "Pa", "Ni₃"], mood: "Swan-like grace, sublime", time: "Any" },
  { id: 39, name: "Hamsanandi", tradition: "Carnatic", system: "53rd melakarta",
    ascent: ["Sa", "Ri₁", "Ga₃", "Ma₂", "Pa", "Da₁", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₁", "Pa", "Ma₂", "Ga₃", "Ri₁", "Sa"],
    notes: ["Sa", "Ri₁", "Ga₃", "Ma₂", "Pa", "Da₁", "Ni₃"], mood: "Ethereal, other-worldly", time: "Any" },
  { id: 40, name: "Hari Kambhoji", tradition: "Carnatic", system: "28th melakarta",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₂", "Pa", "Ma₁", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₂"], mood: "Romantic, gentle", time: "Evening" },
  { id: 41, name: "Hemavati", tradition: "Carnatic", system: "58th melakarta",
    ascent: ["Sa", "Ri₂", "Ga₂", "Ma₂", "Pa", "Da₂", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₂", "Pa", "Ma₂", "Ga₂", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₂", "Ma₂", "Pa", "Da₂", "Ni₂"], mood: "Serious, steady", time: "Any" },
  { id: 42, name: "Hindolam", tradition: "Carnatic", system: "Pentatonic (auḍava)",
    ascent: ["Sa", "Ga₂", "Ma₁", "Da₁", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₁", "Ma₁", "Ga₂", "Sa"],
    notes: ["Sa", "Ga₂", "Ma₁", "Da₁", "Ni₂"], mood: "Serene, ethereal", time: "Early morning" },
  { id: 43, name: "Huseni", tradition: "Carnatic", system: "Janya of 22nd",
    ascent: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Pa", "Da₂", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₂", "Pa", "Ma₁", "Ga₂", "Ri₂", "Ga₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Pa", "Da₂", "Ni₂"], mood: "Plaintive, beautiful", time: "Any" },
  { id: 44, name: "Jaganmohini", tradition: "Carnatic", system: "Janya of 36th",
    ascent: ["Sa", "Ri₃", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ma₁", "Ga₃", "Ri₃", "Sa"],
    notes: ["Sa", "Ri₃", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₃"], mood: "Enchanting, captivating", time: "Any" },
  { id: 45, name: "Janaranjani", tradition: "Carnatic", system: "Janya of 29th",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Da₁", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₁", "Ma₁", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Da₁", "Ni₂"], mood: "Pleasing to all", time: "Any" },
  { id: 46, name: "Jayanthashri", tradition: "Carnatic", system: "Janya of 53rd",
    ascent: ["Sa", "Ri₁", "Ga₃", "Ma₂", "Pa", "Da₁", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₁", "Pa", "Ma₂", "Ga₃", "Ri₁", "Sa"],
    notes: ["Sa", "Ri₁", "Ga₃", "Ma₂", "Pa", "Da₁", "Ni₃"], mood: "Victorious, auspicious", time: "Any" },
  { id: 47, name: "Kadanakuthoohalam", tradition: "Carnatic", system: "Janya of 29th/65th",
    ascent: ["Sa", "Ri₃", "Ga₃", "Ma₂", "Pa", "Da₂", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ma₂", "Ga₃", "Ri₃", "Sa"],
    notes: ["Sa", "Ri₃", "Ga₃", "Ma₂", "Pa", "Da₂", "Ni₃"], mood: "Curiosity, lively", time: "Any" },
  { id: 48, name: "Kalavati", tradition: "Carnatic", system: "Janya of 29th",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ma₁", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₃"], mood: "Artistic grace", time: "Any" },
  { id: 49, name: "Kalyana Vasantham", tradition: "Carnatic", system: "Janya of 65th",
    ascent: ["Sa", "Ri₃", "Ga₃", "Ma₂", "Pa", "Da₂", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ma₂", "Ga₃", "Ri₃", "Sa"],
    notes: ["Sa", "Ri₃", "Ga₃", "Ma₂", "Pa", "Da₂", "Ni₃"], mood: "Auspicious spring", time: "Spring" },
  { id: 50, name: "Kalyani", tradition: "Carnatic", system: "65th melakarta",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₂", "Pa", "Da₂", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ma₂", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₂", "Pa", "Da₂", "Ni₃"], mood: "Devotional, auspicious", time: "Evening" },
  { id: 51, name: "Kamala Manohari", tradition: "Carnatic", system: "Janya of 51st",
    ascent: ["Sa", "Ri₁", "Ga₃", "Ma₂", "Pa", "Da₂", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₂", "Pa", "Ma₂", "Ga₃", "Ri₁", "Sa"],
    notes: ["Sa", "Ri₁", "Ga₃", "Ma₂", "Pa", "Da₂", "Ni₂"], mood: "Lotus-like, pure", time: "Any" },
  { id: 52, name: "Kambhoji", tradition: "Carnatic", system: "Janya of 28th",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₂", "Pa", "Ma₁", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₂"], mood: "Heroic, majestic", time: "Any" },
  { id: 53, name: "Kanada", tradition: "Carnatic", system: "Janya of 22nd",
    ascent: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Pa", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₂", "Pa", "Ma₁", "Ga₂", "Ma₁", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Pa", "Da₂", "Ni₂"], mood: "Dignified, serious", time: "Night" },
  { id: 54, name: "Kannada", tradition: "Carnatic", system: "Janya of 29th",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₂", "Pa", "Ma₁", "Ga₃", "Ma₁", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₂"], mood: "Rich, expressive", time: "Any" },
  { id: 55, name: "Kannada Gowlai", tradition: "Carnatic", system: "Janya of 29th",
    ascent: ["Sa", "Ri₂", "Ma₁", "Pa", "Da₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₂", "Pa", "Ma₁", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₂"], mood: "Contemplative", time: "Any" },
  { id: 56, name: "Kapi", tradition: "Carnatic", system: "Janya of 22nd",
    ascent: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Pa", "Da₂", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₂", "Pa", "Ma₁", "Ga₂", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Pa", "Da₂", "Ni₂"], mood: "Light, folk-like", time: "Any" },
  { id: 57, name: "Kharaharapriya", tradition: "Carnatic", system: "22nd melakarta",
    ascent: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Pa", "Da₂", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₂", "Pa", "Ma₁", "Ga₂", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Pa", "Da₂", "Ni₂"], mood: "Meditative, peaceful", time: "Any" },
  { id: 58, name: "Karna Ranjani", tradition: "Carnatic", system: "Janya of 26th",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₁", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₁", "Pa", "Ma₁", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₁", "Ni₂"], mood: "Ear-pleasing, elegant", time: "Any" },
  { id: 59, name: "Kedara Gowlai", tradition: "Carnatic", system: "Janya of 29th",
    ascent: ["Sa", "Ri₂", "Ma₁", "Pa", "Da₂", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ma₁", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ma₁", "Pa", "Da₂", "Ni₃"], mood: "Steady, composed", time: "Any" },
  { id: 60, name: "Kedaram", tradition: "Carnatic", system: "Janya of 29th",
    ascent: ["Sa", "Ri₂", "Ma₁", "Pa", "Da₂", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ma₁", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₃"], mood: "Settled, content", time: "Any" },
  { id: 61, name: "Keeravani", tradition: "Carnatic", system: "21st melakarta",
    ascent: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Pa", "Da₁", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₁", "Pa", "Ma₁", "Ga₂", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Pa", "Da₁", "Ni₃"], mood: "Melancholic, moving", time: "Any" },
  { id: 62, name: "Khamas", tradition: "Carnatic", system: "Janya of 28th",
    ascent: ["Sa", "Ga₃", "Ma₁", "Pa", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₂", "Pa", "Ma₁", "Ga₃", "Ma₁", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₂"], mood: "Rich, devotional", time: "Any" },
  { id: 63, name: "Kuntalavarali", tradition: "Carnatic", system: "Janya of 45th",
    ascent: ["Sa", "Ri₁", "Ga₂", "Ma₂", "Pa", "Da₁", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₁", "Pa", "Ma₂", "Ga₂", "Ri₁", "Sa"],
    notes: ["Sa", "Ri₁", "Ga₂", "Ma₂", "Pa", "Da₁", "Ni₂"], mood: "Poignant, emotive", time: "Any" },
  { id: 64, name: "Kurinji", tradition: "Carnatic", system: "Janya of 65th",
    ascent: ["Sa", "Ga₃", "Ma₂", "Pa", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Pa", "Ma₂", "Ga₃", "Sa"],
    notes: ["Sa", "Ga₃", "Ma₂", "Pa", "Ni₃"], mood: "Hill-country freshness", time: "Any" },
  { id: 65, name: "Lalitha", tradition: "Carnatic", system: "Janya of 53rd",
    ascent: ["Sa", "Ri₁", "Ga₃", "Ma₂", "Pa", "Da₁", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₁", "Pa", "Ma₂", "Ga₃", "Ri₁", "Sa"],
    notes: ["Sa", "Ri₁", "Ga₃", "Ma₂", "Pa", "Da₁", "Ni₃"], mood: "Graceful, feminine", time: "Any" },
  { id: 66, name: "Lathangi", tradition: "Carnatic", system: "63rd melakarta",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₂", "Pa", "Da₂", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₂", "Pa", "Ma₂", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₂", "Pa", "Da₂", "Ni₂"], mood: "Elegant, vine-like", time: "Any" },
  { id: 67, name: "Maand", tradition: "Carnatic", system: "Janya of 29th",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₂", "Pa", "Ma₁", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₂"], mood: "Folk-royal, Rajasthani", time: "Night" },
  { id: 68, name: "Madhuvanti", tradition: "Carnatic", system: "Janya of 59th",
    ascent: ["Sa", "Ri₂", "Ga₂", "Ma₂", "Pa", "Da₂", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ma₂", "Ga₂", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₂", "Ma₂", "Pa", "Da₂", "Ni₃"], mood: "Sweet as honey", time: "Any" },
  { id: 69, name: "Madhyamavati", tradition: "Carnatic", system: "Janya of 22nd",
    ascent: ["Sa", "Ri₂", "Ma₁", "Pa", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Pa", "Ma₁", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ma₁", "Pa", "Ni₂"], mood: "Emotive, popular", time: "Any" },
  { id: 70, name: "Malahari", tradition: "Carnatic", system: "Janya of 15th",
    ascent: ["Sa", "Ri₁", "Ma₁", "Pa", "Da₁", "Ṡa"], descent: ["Ṡa", "Da₁", "Pa", "Ma₁", "Ri₁", "Sa"],
    notes: ["Sa", "Ri₁", "Ma₁", "Pa", "Da₁"], mood: "Festive, auspicious", time: "Morning" },
  { id: 71, name: "Malayamarutham", tradition: "Carnatic", system: "Janya of 28th",
    ascent: ["Sa", "Ga₃", "Ma₁", "Da₂", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₂", "Ma₁", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Da₂", "Ni₂"], mood: "Gentle breeze, refreshing", time: "Any" },
  { id: 72, name: "Mandari", tradition: "Carnatic", system: "Janya of 16th",
    ascent: ["Sa", "Ri₁", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₂", "Pa", "Ma₁", "Ga₃", "Ri₁", "Sa"],
    notes: ["Sa", "Ri₁", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₂"], mood: "Deep, thoughtful", time: "Any" },
  { id: 73, name: "Manirangu", tradition: "Carnatic", system: "Janya of 29th",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₁", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₁", "Pa", "Ma₁", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₁", "Ni₂"], mood: "Jewel-like, sparkling", time: "Any" },
  { id: 74, name: "Mayamalavagowlai", tradition: "Carnatic", system: "15th melakarta",
    ascent: ["Sa", "Ri₁", "Ga₃", "Ma₁", "Pa", "Da₁", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₁", "Pa", "Ma₁", "Ga₃", "Ri₁", "Sa"],
    notes: ["Sa", "Ri₁", "Ga₃", "Ma₁", "Pa", "Da₁", "Ni₃"], mood: "Austere, devotional", time: "Dawn / Dusk" },
  { id: 75, name: "Mohana Kalyani", tradition: "Carnatic", system: "Janya of 65th",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₂", "Pa", "Da₂", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ma₂", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₂", "Pa", "Da₂", "Ni₃"], mood: "Enchanting beauty", time: "Any" },
  { id: 76, name: "Mohanam", tradition: "Carnatic", system: "Janya of 28th",
    ascent: ["Sa", "Ri₂", "Ga₃", "Pa", "Da₂", "Ṡa"], descent: ["Ṡa", "Da₂", "Pa", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Pa", "Da₂"], mood: "Enchanting, folk-pentatonic", time: "Any" },
  { id: 77, name: "Mukhari", tradition: "Carnatic", system: "Janya of 20th",
    ascent: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Pa", "Da₁", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₁", "Pa", "Ma₁", "Ga₂", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Pa", "Da₁", "Ni₂"], mood: "Bhakti, devotional depth", time: "Any" },
  { id: 78, name: "Nadanamakriya", tradition: "Carnatic", system: "Janya of 29th",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₁", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₁", "Pa", "Ma₁", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₁", "Ni₂"], mood: "Pleasing, rhythmic", time: "Any" },
  { id: 79, name: "Nagaswarali", tradition: "Carnatic", system: "Janya of 53rd",
    ascent: ["Sa", "Ri₁", "Ga₃", "Ma₂", "Pa", "Da₂", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ma₂", "Ga₃", "Ri₁", "Sa"],
    notes: ["Sa", "Ri₁", "Ga₃", "Ma₂", "Pa", "Da₂", "Ni₃"], mood: "Festive, shehnai-like", time: "Morning" },
  { id: 80, name: "Nalinakanthi", tradition: "Carnatic", system: "Janya of 29th",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ma₁", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₃"], mood: "Lotus-pure, serene", time: "Any" },
  { id: 81, name: "Nasikabhooshani", tradition: "Carnatic", system: "70th melakarta",
    ascent: ["Sa", "Ri₃", "Ga₃", "Ma₂", "Pa", "Da₂", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ma₂", "Ga₃", "Ri₃", "Sa"],
    notes: ["Sa", "Ri₃", "Ga₃", "Ma₂", "Pa", "Da₂", "Ni₃"], mood: "Ornamental, rich", time: "Any" },
  { id: 82, name: "Natabhairavi", tradition: "Carnatic", system: "20th melakarta",
    ascent: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Pa", "Da₁", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₁", "Pa", "Ma₁", "Ga₂", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Pa", "Da₁", "Ni₂"], mood: "Melancholic, mellow", time: "Afternoon" },
  { id: 83, name: "Nattai", tradition: "Carnatic", system: "Janya of 36th",
    ascent: ["Sa", "Ri₃", "Ga₃", "Ma₁", "Pa", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Pa", "Ma₁", "Ga₃", "Ri₃", "Ga₃", "Sa"],
    notes: ["Sa", "Ri₃", "Ga₃", "Ma₁", "Pa", "Ni₃"], mood: "Majestic, concert-opener", time: "Morning" },
  { id: 84, name: "Nattai Kurinji", tradition: "Carnatic", system: "Janya of 65th",
    ascent: ["Sa", "Ri₃", "Ga₃", "Ma₂", "Pa", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Pa", "Ma₂", "Ga₃", "Ri₃", "Sa"],
    notes: ["Sa", "Ri₃", "Ga₃", "Ma₂", "Pa", "Ni₃"], mood: "Bright, hill-fresh", time: "Any" },
  { id: 85, name: "Navarasa Kanada", tradition: "Carnatic", system: "Janya of 22nd",
    ascent: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Pa", "Da₂", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₂", "Pa", "Ma₁", "Ga₂", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Pa", "Da₂", "Ni₂"], mood: "Nine emotions, expressive", time: "Any" },
  { id: 86, name: "Nayaki", tradition: "Carnatic", system: "Janya of 22nd",
    ascent: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Pa", "Da₂", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₂", "Pa", "Ma₁", "Ga₂", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Pa", "Da₂", "Ni₂"], mood: "Heroine-like, charming", time: "Any" },
  { id: 87, name: "Neelambari", tradition: "Carnatic", system: "Janya of 29th",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₂", "Pa", "Ma₁", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₂"], mood: "Lullaby, sleep-inducing", time: "Night" },
  { id: 88, name: "Neethimathi", tradition: "Carnatic", system: "Janya of 8th",
    ascent: ["Sa", "Ri₁", "Ga₂", "Ma₁", "Pa", "Da₂", "Ni₁", "Ṡa"], descent: ["Ṡa", "Ni₁", "Da₂", "Pa", "Ma₁", "Ga₂", "Ri₁", "Sa"],
    notes: ["Sa", "Ri₁", "Ga₂", "Ma₁", "Pa", "Da₂", "Ni₁"], mood: "Righteous, just", time: "Any" },
  { id: 89, name: "Pantuvarali", tradition: "Carnatic", system: "51st melakarta",
    ascent: ["Sa", "Ri₁", "Ga₃", "Ma₂", "Pa", "Da₁", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₁", "Pa", "Ma₂", "Ga₃", "Ri₁", "Sa"],
    notes: ["Sa", "Ri₁", "Ga₃", "Ma₂", "Pa", "Da₁", "Ni₃"], mood: "Vivid, striking contrast", time: "Any" },
  { id: 90, name: "Poornachandrika", tradition: "Carnatic", system: "Janya of 29th",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ma₁", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₃"], mood: "Full-moon radiance", time: "Night" },
  { id: 91, name: "Poorvikalyani", tradition: "Carnatic", system: "Janya of 65th",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₂", "Pa", "Da₁", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₁", "Pa", "Ma₂", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₂", "Pa", "Da₁", "Ni₃"], mood: "Eastern grandeur", time: "Evening" },
  { id: 92, name: "Punnagavarali", tradition: "Carnatic", system: "Janya of 8th",
    ascent: ["Sa", "Ri₁", "Ga₂", "Ma₁", "Pa", "Da₁", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₁", "Pa", "Ma₁", "Ga₂", "Ri₁", "Sa"],
    notes: ["Sa", "Ri₁", "Ga₂", "Ma₁", "Pa", "Da₁", "Ni₂"], mood: "Plaintive, fragrant sorrow", time: "Any" },
  { id: 93, name: "Ramapriya", tradition: "Carnatic", system: "52nd melakarta",
    ascent: ["Sa", "Ri₂", "Ga₂", "Ma₂", "Pa", "Da₁", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₁", "Pa", "Ma₂", "Ga₂", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₂", "Ma₂", "Pa", "Da₁", "Ni₃"], mood: "Pleasing to Rama, devotional", time: "Any" },
  { id: 94, name: "Ranjani", tradition: "Carnatic", system: "Janya of 59th",
    ascent: ["Sa", "Ga₂", "Ri₂", "Ga₂", "Ma₂", "Pa", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Pa", "Ma₂", "Ga₂", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₂", "Ma₂", "Pa", "Ni₂"], mood: "Pleasing, enrapturing", time: "Any" },
  { id: 95, name: "Rasikapriya", tradition: "Carnatic", system: "72nd melakarta",
    ascent: ["Sa", "Ri₃", "Ga₃", "Ma₂", "Pa", "Da₃", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₃", "Pa", "Ma₂", "Ga₃", "Ri₃", "Sa"],
    notes: ["Sa", "Ri₃", "Ga₃", "Ma₂", "Pa", "Da₃", "Ni₃"], mood: "Connoisseur's delight", time: "Any" },
  { id: 96, name: "Rathipathipriya", tradition: "Carnatic", system: "Janya of 36th",
    ascent: ["Sa", "Ri₃", "Ga₃", "Ma₁", "Pa", "Da₃", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₃", "Pa", "Ma₁", "Ga₃", "Ri₃", "Sa"],
    notes: ["Sa", "Ri₃", "Ga₃", "Ma₁", "Pa", "Da₃", "Ni₃"], mood: "Dear to Manmatha, romantic", time: "Any" },
  { id: 97, name: "Reethigowlai", tradition: "Carnatic", system: "Janya of 20th",
    ascent: ["Sa", "Ga₂", "Ma₁", "Pa", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Pa", "Ma₁", "Ga₂", "Ri₁", "Sa"],
    notes: ["Sa", "Ri₁", "Ga₂", "Ma₁", "Pa", "Ni₂"], mood: "Bhakti-filled, touching", time: "Any" },
  { id: 98, name: "Revagupti", tradition: "Carnatic", system: "Janya of 36th",
    ascent: ["Sa", "Ri₃", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ma₁", "Ga₃", "Ri₃", "Sa"],
    notes: ["Sa", "Ri₃", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₃"], mood: "Hidden, secretive", time: "Any" },
  { id: 99, name: "Revati", tradition: "Carnatic", system: "Janya of 8th",
    ascent: ["Sa", "Ri₁", "Ma₁", "Pa", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Pa", "Ma₁", "Ri₁", "Sa"],
    notes: ["Sa", "Ri₁", "Ma₁", "Pa", "Ni₂"], mood: "Light, folk, auspicious", time: "Morning" },
  { id: 100, name: "Sahana", tradition: "Carnatic", system: "Janya of 28th",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ma₁", "Ga₃", "Ri₂", "Ma₁", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₃"], mood: "Patient endurance, moving", time: "Any" },
  { id: 101, name: "Sama", tradition: "Carnatic", system: "Janya of 29th",
    ascent: ["Sa", "Ga₃", "Ma₁", "Pa", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Pa", "Ma₁", "Ga₃", "Sa"],
    notes: ["Sa", "Ga₃", "Ma₁", "Pa", "Ni₂"], mood: "Equal-minded, calm", time: "Any" },
  { id: 102, name: "Saramati", tradition: "Carnatic", system: "Janya of 65th",
    ascent: ["Sa", "Ri₃", "Ga₃", "Ma₂", "Pa", "Da₂", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ma₂", "Ga₃", "Ri₃", "Sa"],
    notes: ["Sa", "Ri₃", "Ga₃", "Ma₂", "Pa", "Da₂", "Ni₃"], mood: "Essential beauty", time: "Any" },
  { id: 103, name: "Saranga", tradition: "Carnatic", system: "Janya of 29th",
    ascent: ["Sa", "Ri₂", "Ma₁", "Pa", "Da₂", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ma₁", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ma₁", "Pa", "Da₂", "Ni₃"], mood: "Midday vitality", time: "Noon" },
  { id: 104, name: "Sarasangi", tradition: "Carnatic", system: "27th melakarta",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₁", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₁", "Pa", "Ma₁", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₁", "Ni₃"], mood: "Melodious, flowing", time: "Any" },
  { id: 105, name: "Saraswathi", tradition: "Carnatic", system: "Janya of 65th",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₂", "Pa", "Da₂", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ma₂", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₂", "Pa", "Da₂", "Ni₃"], mood: "Goddess-like, learned", time: "Any" },
  { id: 106, name: "Saveri", tradition: "Carnatic", system: "Janya of 15th",
    ascent: ["Sa", "Ri₁", "Ma₁", "Pa", "Da₁", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₁", "Pa", "Ma₁", "Ga₃", "Ri₁", "Sa"],
    notes: ["Sa", "Ri₁", "Ga₃", "Ma₁", "Pa", "Da₁", "Ni₂"], mood: "Dawn freshness, calm", time: "Dawn" },
  { id: 107, name: "Senjurutti", tradition: "Carnatic", system: "Janya of 36th",
    ascent: ["Sa", "Ri₃", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ma₁", "Ga₃", "Ri₃", "Sa"],
    notes: ["Sa", "Ri₃", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₃"], mood: "Crisp, lively", time: "Any" },
  { id: 108, name: "Shankarabaranam", tradition: "Carnatic", system: "29th melakarta",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ma₁", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₃"], mood: "Heroic, all-encompassing", time: "All times" },
  { id: 109, name: "Shanmukhapriya", tradition: "Carnatic", system: "56th melakarta",
    ascent: ["Sa", "Ri₂", "Ga₂", "Ma₂", "Pa", "Da₂", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₂", "Pa", "Ma₂", "Ga₂", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₂", "Ma₂", "Pa", "Da₂", "Ni₂"], mood: "Devotional to Shanmukha", time: "Any" },
  { id: 110, name: "Shri Ragam", tradition: "Carnatic", system: "Janya of 22nd",
    ascent: ["Sa", "Ri₂", "Ma₁", "Pa", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Pa", "Ma₁", "Ri₂", "Ga₂", "Ma₁", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Pa", "Ni₂"], mood: "Majestic, profound", time: "Any" },
  { id: 111, name: "Simhendramadhyamam", tradition: "Carnatic", system: "57th melakarta",
    ascent: ["Sa", "Ri₁", "Ga₃", "Ma₂", "Pa", "Da₁", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₁", "Pa", "Ma₂", "Ga₃", "Ri₁", "Sa"],
    notes: ["Sa", "Ri₁", "Ga₃", "Ma₂", "Pa", "Da₁", "Ni₃"], mood: "Lion-middle, powerful", time: "Any" },
  { id: 112, name: "Sindhu Bhairavi", tradition: "Carnatic", system: "Janya of 20th",
    ascent: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Pa", "Da₁", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₁", "Pa", "Ma₁", "Ga₂", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Pa", "Da₁", "Ni₂"], mood: "Melancholic, Sindhu valley", time: "Any" },
  { id: 113, name: "Sivaranjani", tradition: "Carnatic", system: "Janya of 22nd",
    ascent: ["Sa", "Ri₂", "Ga₂", "Pa", "Da₂", "Ṡa"], descent: ["Ṡa", "Da₂", "Pa", "Ga₂", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₂", "Pa", "Da₂"], mood: "Dear to Shiva, emotive", time: "Any" },
  { id: 114, name: "Sowrashtram", tradition: "Carnatic", system: "Janya of 16th",
    ascent: ["Sa", "Ri₁", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ma₁", "Ga₃", "Ri₁", "Sa"],
    notes: ["Sa", "Ri₁", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₃"], mood: "Saurashtra folk, festive", time: "Morning" },
  { id: 115, name: "Sriranjani", tradition: "Carnatic", system: "Janya of 22nd",
    ascent: ["Sa", "Ga₂", "Ri₂", "Ga₂", "Ma₁", "Da₂", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₂", "Ma₁", "Ga₂", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Da₂", "Ni₂"], mood: "Enrapturing Lakshmi", time: "Any" },
  { id: 116, name: "Subha Pantuvarali", tradition: "Carnatic", system: "45th melakarta",
    ascent: ["Sa", "Ri₁", "Ga₂", "Ma₂", "Pa", "Da₁", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₁", "Pa", "Ma₂", "Ga₂", "Ri₁", "Sa"],
    notes: ["Sa", "Ri₁", "Ga₂", "Ma₂", "Pa", "Da₁", "Ni₂"], mood: "Plaintive, poignant", time: "Any" },
  { id: 117, name: "Suddha Dhanyasi", tradition: "Carnatic", system: "Janya of 20th",
    ascent: ["Sa", "Ga₂", "Ma₁", "Pa", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Pa", "Ma₁", "Ga₂", "Sa"],
    notes: ["Sa", "Ga₂", "Ma₁", "Pa", "Ni₂"], mood: "Pure devotion, simple", time: "Any" },
  { id: 118, name: "Suddha Saveri", tradition: "Carnatic", system: "Janya of 29th",
    ascent: ["Sa", "Ri₂", "Ma₁", "Pa", "Da₂", "Ṡa"], descent: ["Ṡa", "Da₂", "Pa", "Ma₁", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ma₁", "Pa", "Da₂"], mood: "Pure, auspicious", time: "Morning" },
  { id: 119, name: "Sumanesaranjani", tradition: "Carnatic", system: "Janya of 22nd",
    ascent: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Da₂", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₂", "Ma₁", "Ga₂", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₂", "Ma₁", "Da₂", "Ni₂"], mood: "Flower-enrapturing", time: "Any" },
  { id: 120, name: "Sunadavinodini", tradition: "Carnatic", system: "Janya of 29th",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ma₁", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₃"], mood: "Sound-delighting", time: "Any" },
  { id: 121, name: "Surutti", tradition: "Carnatic", system: "Janya of 29th",
    ascent: ["Sa", "Ri₂", "Ma₁", "Pa", "Da₂", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ma₁", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₃"], mood: "Brisk, tune-like", time: "Any" },
  { id: 122, name: "Surya", tradition: "Carnatic", system: "Janya of 36th",
    ascent: ["Sa", "Ri₃", "Ga₃", "Ma₁", "Pa", "Da₃", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₃", "Pa", "Ma₁", "Ga₃", "Ri₃", "Sa"],
    notes: ["Sa", "Ri₃", "Ga₃", "Ma₁", "Pa", "Da₃", "Ni₃"], mood: "Solar radiance, powerful", time: "Noon" },
  { id: 123, name: "Thilang", tradition: "Carnatic", system: "Janya of 28th",
    ascent: ["Sa", "Ga₃", "Ma₁", "Pa", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₂", "Ni₂", "Pa", "Ma₁", "Ga₃", "Sa"],
    notes: ["Sa", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₂"], mood: "Playful, folk swing", time: "Any" },
  { id: 124, name: "Thodi", tradition: "Carnatic", system: "8th melakarta",
    ascent: ["Sa", "Ri₁", "Ga₂", "Ma₂", "Pa", "Da₁", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₁", "Pa", "Ma₂", "Ga₂", "Ri₁", "Sa"],
    notes: ["Sa", "Ri₁", "Ga₂", "Ma₂", "Pa", "Da₁", "Ni₂"], mood: "Poignant, deep pathos", time: "Morning" },
  { id: 125, name: "Vachaspati", tradition: "Carnatic", system: "64th melakarta",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₂", "Pa", "Da₂", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₂", "Pa", "Ma₂", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₂", "Pa", "Da₂", "Ni₂"], mood: "Word-lord, eloquent", time: "Any" },
  { id: 126, name: "Valaji", tradition: "Carnatic", system: "Janya of 36th",
    ascent: ["Sa", "Ri₃", "Pa", "Da₂", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ri₃", "Sa"],
    notes: ["Sa", "Ri₃", "Pa", "Da₂", "Ni₃"], mood: "Swift, sharp", time: "Any" },
  { id: 127, name: "Varali", tradition: "Carnatic", system: "Janya of 39th",
    ascent: ["Sa", "Ri₁", "Ga₂", "Ma₂", "Pa", "Da₁", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₁", "Pa", "Ma₂", "Ga₂", "Ri₁", "Sa"],
    notes: ["Sa", "Ri₁", "Ga₂", "Ma₂", "Pa", "Da₁", "Ni₂"], mood: "Intense, unique mood", time: "Any" },
  { id: 128, name: "Varamu", tradition: "Carnatic", system: "Janya of 16th",
    ascent: ["Sa", "Ri₁", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ma₁", "Ga₃", "Ri₁", "Sa"],
    notes: ["Sa", "Ri₁", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₃"], mood: "Boon-giving, auspicious", time: "Any" },
  { id: 129, name: "Vasantha", tradition: "Carnatic", system: "Janya of 65th",
    ascent: ["Sa", "Ri₃", "Ga₃", "Ma₂", "Da₂", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Ma₂", "Ga₃", "Ri₃", "Sa"],
    notes: ["Sa", "Ri₃", "Ga₃", "Ma₂", "Da₂", "Ni₃"], mood: "Spring, fresh blooms", time: "Spring" },
  { id: 130, name: "Vasanthi", tradition: "Carnatic", system: "Janya of 65th",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Da₂", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Ma₁", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Da₂", "Ni₃"], mood: "Youthful spring", time: "Any" },
  { id: 131, name: "Vijayanagari", tradition: "Carnatic", system: "Janya of 29th",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ma₁", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₃"], mood: "Victorious empire", time: "Any" },
  { id: 132, name: "Yadukula Kambhoji", tradition: "Carnatic", system: "Janya of 28th",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₂", "Ṡa"], descent: ["Ṡa", "Ni₂", "Da₂", "Pa", "Ma₁", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₁", "Pa", "Da₂", "Ni₂"], mood: "Yadu-clan, royal", time: "Evening" },
  { id: 133, name: "Yamuna Kalyani", tradition: "Carnatic", system: "Janya of 65th",
    ascent: ["Sa", "Ri₂", "Ga₃", "Ma₂", "Pa", "Da₂", "Ni₃", "Ṡa"], descent: ["Ṡa", "Ni₃", "Da₂", "Pa", "Ma₂", "Ga₃", "Ri₂", "Sa"],
    notes: ["Sa", "Ri₂", "Ga₃", "Ma₂", "Pa", "Da₂", "Ni₃"], mood: "Yamuna river, serene", time: "Evening" },
];

// ── Icons ────────────────────────────────────────────────────────────────────

function IconMusic({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" />
    </svg>
  );
}
function IconList({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <line x1="8" y1="6" x2="21" y2="6" /><line x1="8" y1="12" x2="21" y2="12" /><line x1="8" y1="18" x2="21" y2="18" />
      <line x1="3" y1="6" x2="3.01" y2="6" /><line x1="3" y1="12" x2="3.01" y2="12" /><line x1="3" y1="18" x2="3.01" y2="18" />
    </svg>
  );
}
function IconViolin({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2C10 4 8 5 6 6c2 2 2 4 2 6s-1 4-2 6c2-1 4-1 6-1s4 0 6 1c-1-2-2-4-2-6s0-4 2-6c-2-1-4-2-6-4z" />
      <line x1="12" y1="8" x2="12" y2="16" />
    </svg>
  );
}
function IconSearch({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}
function IconPlus({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}
function IconChevronDown({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}
function IconImport({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function noteColor(note: string): { bg: string; text: string; border: string } {
  if (note.includes("♭") || note.includes("b")) return { bg: "rgba(251,146,60,0.12)", text: "#fb923c", border: "rgba(251,146,60,0.25)" };
  if (note.includes("♯") || note.includes("#")) return { bg: "rgba(167,139,250,0.12)", text: "#a78bfa", border: "rgba(167,139,250,0.25)" };
  if (note.includes("₁") || note.includes("₂") || note.includes("₃")) return { bg: "rgba(34,211,238,0.10)", text: "#22d3ee", border: "rgba(34,211,238,0.22)" };
  if (note === "Sa" || note === "Pa" || note === "Ṡa") return { bg: "rgba(255,255,255,0.06)", text: "#e2e8f0", border: "rgba(255,255,255,0.10)" };
  return { bg: "rgba(255,255,255,0.04)", text: "#94a3b8", border: "rgba(255,255,255,0.08)" };
}

// ── Components ────────────────────────────────────────────────────────────────

function SongRow({ song, index }: { song: Song; index: number }) {
  return (
    <div
      className="group flex items-center gap-4 px-4 py-3 rounded-lg cursor-pointer transition-colors duration-100"
      style={{ background: "transparent" }}
      onMouseEnter={e => (e.currentTarget.style.background = "rgba(255,255,255,0.04)")}
      onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
    >
      <span
        className="w-5 text-right text-xs flex-shrink-0 tabular-nums"
        style={{ color: "rgba(148,163,184,0.5)", fontFamily: "'JetBrains Mono',monospace" }}
      >
        {index + 1}
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate" style={{ color: "#e2e8f0" }}>{song.title}</p>
        <p className="text-xs truncate mt-0.5" style={{ color: "#64748b" }}>{song.artist}</p>
      </div>
      <span
        className="text-xs font-semibold px-2.5 py-1 rounded-md flex-shrink-0"
        style={{
          fontFamily: "'JetBrains Mono',monospace",
          background: song.minor ? "rgba(139,92,246,0.15)" : "rgba(34,211,238,0.10)",
          color: song.minor ? "#a78bfa" : "#22d3ee",
          border: `1px solid ${song.minor ? "rgba(139,92,246,0.25)" : "rgba(34,211,238,0.20)"}`,
        }}
      >
        {song.key}{song.minor ? "m" : ""}
      </span>
      <span className="text-xs flex-shrink-0 hidden sm:block" style={{ color: "#475569", fontFamily: "'JetBrains Mono',monospace", minWidth: "56px", textAlign: "right" }}>
        {song.date}
      </span>
    </div>
  );
}

function SetlistCard({ setlist }: { setlist: Setlist }) {
  const colors = ["#8b5cf6", "#06b6d4", "#10b981", "#f59e0b"];
  const color = colors[setlist.id % colors.length];
  return (
    <div
      className="rounded-xl p-5 cursor-pointer transition-all duration-150 flex flex-col gap-4"
      style={{
        background: "#0f1117",
        border: "1px solid rgba(255,255,255,0.06)",
      }}
      onMouseEnter={e => { (e.currentTarget as HTMLDivElement).style.borderColor = `${color}40`; (e.currentTarget as HTMLDivElement).style.background = "#131520"; }}
      onMouseLeave={e => { (e.currentTarget as HTMLDivElement).style.borderColor = "rgba(255,255,255,0.06)"; (e.currentTarget as HTMLDivElement).style.background = "#0f1117"; }}
    >
      <div className="flex items-start justify-between">
        <div
          className="w-10 h-10 rounded-lg flex items-center justify-center text-base"
          style={{ background: `${color}20`, color }}
        >
          ☰
        </div>
        <span
          className="text-xs px-2.5 py-1 rounded-full font-medium"
          style={{ background: `${color}18`, color }}
        >
          Setlist
        </span>
      </div>
      <div>
        <h3 className="font-semibold text-base" style={{ color: "#e2e8f0" }}>{setlist.name}</h3>
        <p className="text-xs mt-0.5" style={{ color: "#475569" }}>{setlist.count} songs</p>
      </div>
      <div className="flex gap-1.5 flex-wrap">
        {setlist.keys.map(k => (
          <span key={k} className="text-xs px-1.5 py-0.5 rounded" style={{ background: "rgba(255,255,255,0.05)", color: "#64748b", fontFamily: "'JetBrains Mono',monospace" }}>
            {k}
          </span>
        ))}
      </div>
    </div>
  );
}

function RagamRow({ ragam }: { ragam: Ragam }) {
  const [open, setOpen] = useState(false);
  const isCarnatic = ragam.tradition === "Carnatic";
  const accent = isCarnatic ? "#f59e0b" : "#8b5cf6";

  return (
    <div
      className="rounded-xl overflow-hidden transition-all duration-150"
      style={{ background: "#0f1117", border: `1px solid ${open ? `${accent}35` : "rgba(255,255,255,0.06)"}` }}
    >
      <button
        className="w-full text-left p-4 flex items-center gap-4"
        onClick={() => setOpen(o => !o)}
      >
        <div className="flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: `${accent}18` }}>
          <span style={{ color: accent, fontFamily: "'JetBrains Mono',monospace", fontSize: "11px", fontWeight: 600 }}>
            {ragam.name.slice(0, 2).toUpperCase()}
          </span>
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-sm" style={{ color: "#e2e8f0" }}>{ragam.name}</span>
            <span
              className="text-xs px-2 py-0.5 rounded-full"
              style={{ background: `${accent}15`, color: accent }}
            >
              {ragam.tradition}
            </span>
          </div>
          <p className="text-xs mt-0.5 truncate" style={{ color: "#475569" }}>{ragam.system} · {ragam.mood}</p>
        </div>

        <div className="flex items-center gap-3 flex-shrink-0">
          <div className="hidden sm:flex gap-1">
            {ragam.notes.map(n => {
              const c = noteColor(n);
              return (
                <span
                  key={n}
                  className="text-xs px-1.5 py-0.5 rounded font-mono"
                  style={{ background: c.bg, color: c.text, border: `1px solid ${c.border}`, fontFamily: "'JetBrains Mono',monospace", fontSize: "10px" }}
                >
                  {n}
                </span>
              );
            })}
          </div>
          <span style={{ color: "#475569", transform: open ? "rotate(180deg)" : "none", transition: "transform 0.2s", display: "block" }}>
            <IconChevronDown />
          </span>
        </div>
      </button>

      {open && (
        <div className="px-4 pb-4" style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
          <div className="pt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <p className="text-xs uppercase tracking-widest mb-2" style={{ color: "#334155", letterSpacing: "0.12em" }}>Ārohaṇa (Ascent)</p>
              <div className="flex flex-wrap gap-1.5">
                {ragam.ascent.map((n, i) => {
                  const c = noteColor(n);
                  return (
                    <span key={i} className="text-xs px-2 py-1 rounded-md font-mono" style={{ background: c.bg, color: c.text, border: `1px solid ${c.border}`, fontFamily: "'JetBrains Mono',monospace" }}>
                      {n}
                    </span>
                  );
                })}
              </div>
            </div>
            <div>
              <p className="text-xs uppercase tracking-widest mb-2" style={{ color: "#334155", letterSpacing: "0.12em" }}>Avarohaṇa (Descent)</p>
              <div className="flex flex-wrap gap-1.5">
                {ragam.descent.map((n, i) => {
                  const c = noteColor(n);
                  return (
                    <span key={i} className="text-xs px-2 py-1 rounded-md font-mono" style={{ background: c.bg, color: c.text, border: `1px solid ${c.border}`, fontFamily: "'JetBrains Mono',monospace" }}>
                      {n}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
          <div className="flex gap-6 mt-4">
            <div>
              <p className="text-xs uppercase tracking-widest mb-1" style={{ color: "#334155", letterSpacing: "0.10em" }}>Time</p>
              <p className="text-sm" style={{ color: "#94a3b8" }}>{ragam.time}</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-widest mb-1" style={{ color: "#334155", letterSpacing: "0.10em" }}>Mood</p>
              <p className="text-sm" style={{ color: "#94a3b8" }}>{ragam.mood}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── App ───────────────────────────────────────────────────────────────────────

export default function App() {
  const [tab, setTab] = useState<Tab>("songs");
  const [search, setSearch] = useState("");
  const [ragamTrad] = useState<"All">("All");

  const filteredSongs = useMemo(() => {
    const q = search.toLowerCase();
    return SONGS.filter(s =>
      s.title.toLowerCase().includes(q) || s.artist.toLowerCase().includes(q) || s.key.toLowerCase().includes(q)
    );
  }, [search]);

  const filteredSetlists = useMemo(() => {
    const q = search.toLowerCase();
    return SETLISTS.filter(s => s.name.toLowerCase().includes(q));
  }, [search]);

  const filteredRagams = useMemo(() => {
    const q = search.toLowerCase();
    if (!q) return RAGAMS;
    return RAGAMS.filter(r =>
      r.name.toLowerCase().includes(q) || r.mood.toLowerCase().includes(q) ||
      r.system.toLowerCase().includes(q) || r.notes.some(n => n.toLowerCase().includes(q))
    );
  }, [search]);

  const navItems: { id: Tab; label: string; icon: React.ReactNode; count: number }[] = [
    { id: "songs", label: "Songs", icon: <IconMusic />, count: SONGS.length },
    { id: "setlists", label: "Setlists", icon: <IconList />, count: SETLISTS.length },
    { id: "violin", label: "Violin & Ragam", icon: <IconViolin />, count: RAGAMS.length },
  ];

  return (
    <div className="flex h-full" style={{ background: "#080a0f", color: "#e2e8f0", fontFamily: "'Inter',sans-serif" }}>

      {/* Sidebar */}
      <aside
        className="flex flex-col gap-1 py-5 flex-shrink-0"
        style={{
          width: "220px",
          borderRight: "1px solid rgba(255,255,255,0.05)",
          background: "#080a0f",
        }}
      >
        {/* Logo */}
        <div className="flex items-center gap-2.5 px-4 mb-6">
          <div
            className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
            style={{ background: "linear-gradient(135deg,#8b5cf6,#6366f1)" }}
          >
            <span style={{ color: "#fff", fontSize: "13px" }}>♪</span>
          </div>
          <span className="font-semibold text-sm" style={{ color: "#e2e8f0" }}>
            DotWav<span style={{ color: "#8b5cf6" }}>Sheets</span>
          </span>
        </div>

        {/* Nav */}
        <nav className="flex flex-col gap-0.5 px-2">
          {navItems.map(item => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => { setTab(item.id); setSearch(""); }}
                className="flex items-center gap-3 px-3 py-2.5 rounded-lg w-full text-left transition-all duration-100 text-sm"
                style={{
                  background: active ? "rgba(139,92,246,0.15)" : "transparent",
                  color: active ? "#c4b5fd" : "#64748b",
                  fontWeight: active ? 500 : 400,
                  border: active ? "1px solid rgba(139,92,246,0.20)" : "1px solid transparent",
                }}
                onMouseEnter={e => { if (!active) (e.currentTarget as HTMLButtonElement).style.color = "#94a3b8"; }}
                onMouseLeave={e => { if (!active) (e.currentTarget as HTMLButtonElement).style.color = "#64748b"; }}
              >
                <span style={{ color: active ? "#a78bfa" : "inherit", opacity: active ? 1 : 0.6 }}>{item.icon}</span>
                <span className="flex-1">{item.label}</span>
                <span
                  className="text-xs rounded px-1.5 py-0.5"
                  style={{ background: "rgba(255,255,255,0.05)", color: "#475569", fontFamily: "'JetBrains Mono',monospace" }}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Spacer + footer */}
        <div className="flex-1" />
        <div className="px-4 pt-4" style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
          <p className="text-xs" style={{ color: "#1e293b", fontFamily: "'JetBrains Mono',monospace", letterSpacing: "0.08em" }}>DOTWAVPROJEKT</p>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0">

        {/* Top bar */}
        <header
          className="flex items-center gap-4 px-6 py-4 flex-shrink-0"
          style={{ borderBottom: "1px solid rgba(255,255,255,0.05)", background: "#080a0f" }}
        >
          {/* Search */}
          <div className="relative flex-1 max-w-md">
            <span className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "#334155" }}>
              <IconSearch />
            </span>
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder={
                tab === "songs" ? "Search songs, artists, keys…"
                : tab === "setlists" ? "Search setlists…"
                : "Search ragams, moods, notes…"
              }
              className="w-full text-sm rounded-lg pl-9 pr-4 py-2 outline-none transition-all"
              style={{
                background: "#0f1117",
                border: "1px solid rgba(255,255,255,0.07)",
                color: "#e2e8f0",
                fontFamily: "'Inter',sans-serif",
              }}
              onFocus={e => { e.currentTarget.style.borderColor = "rgba(139,92,246,0.5)"; e.currentTarget.style.boxShadow = "0 0 0 3px rgba(139,92,246,0.08)"; }}
              onBlur={e => { e.currentTarget.style.borderColor = "rgba(255,255,255,0.07)"; e.currentTarget.style.boxShadow = "none"; }}
            />
          </div>

          <div className="flex-1" />

          {tab === "songs" && (
            <button
              className="flex items-center gap-2 text-xs px-3 py-2 rounded-lg transition-all"
              style={{ background: "#0f1117", border: "1px solid rgba(255,255,255,0.07)", color: "#8b5cf6" }}
            >
              <IconImport size={13} />
              Import from Naadan Chords
            </button>
          )}

          {tab === "violin" && (
            <span className="text-xs px-2.5 py-1 rounded-full font-medium" style={{ background: "rgba(245,158,11,0.12)", color: "#f59e0b" }}>
              Carnatic · {filteredRagams.length} ragas
            </span>
          )}

          <button
            className="flex items-center gap-2 text-sm px-4 py-2 rounded-lg font-medium transition-all"
            style={{ background: "linear-gradient(135deg,#8b5cf6,#6366f1)", color: "#fff" }}
          >
            <IconPlus size={14} />
            {tab === "songs" ? "New Song" : tab === "setlists" ? "New Setlist" : "Add Ragam"}
          </button>
        </header>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-6">

          {/* Page header */}
          <div className="mb-6 flex items-end justify-between">
            <div>
              <h1 className="text-2xl font-semibold" style={{ color: "#f1f5f9", letterSpacing: "-0.02em" }}>
                {tab === "songs" ? "Your Songs" : tab === "setlists" ? "Your Setlists" : "Violin & Ragam"}
              </h1>
              <p className="text-sm mt-1" style={{ color: "#475569" }}>
                {tab === "songs"
                  ? `${filteredSongs.length} chord sheets`
                  : tab === "setlists"
                  ? `${filteredSetlists.length} performance sets`
                  : `${filteredRagams.length} classical ragams · click any to expand āroh / avaroh`}
              </p>
            </div>
          </div>

          {/* Songs tab */}
          {tab === "songs" && (
            <div
              className="rounded-xl overflow-hidden"
              style={{ background: "#0b0d14", border: "1px solid rgba(255,255,255,0.05)" }}
            >
              {/* Table header */}
              <div
                className="flex items-center gap-4 px-4 py-2.5"
                style={{ borderBottom: "1px solid rgba(255,255,255,0.05)" }}
              >
                <span className="w-5" />
                <span className="flex-1 text-xs uppercase tracking-widest" style={{ color: "#334155" }}>Title</span>
                <span className="text-xs uppercase tracking-widest" style={{ color: "#334155", minWidth: "52px", textAlign: "center" }}>Key</span>
                <span className="text-xs uppercase tracking-widest hidden sm:block" style={{ color: "#334155", minWidth: "56px", textAlign: "right" }}>Date</span>
              </div>

              {filteredSongs.length === 0 ? (
                <div className="py-16 text-center text-sm" style={{ color: "#334155" }}>No songs match your search.</div>
              ) : (
                <div className="py-1">
                  {filteredSongs.map((s, i) => <SongRow key={s.id} song={s} index={i} />)}
                </div>
              )}

              {/* Add row */}
              <div
                className="flex items-center gap-4 px-4 py-3 cursor-pointer transition-colors"
                style={{ borderTop: "1px solid rgba(255,255,255,0.04)" }}
                onMouseEnter={e => (e.currentTarget.style.background = "rgba(255,255,255,0.02)")}
                onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
              >
                <span className="w-5" />
                <span className="flex items-center gap-2 text-sm" style={{ color: "#334155" }}>
                  <IconPlus size={14} />
                  Create new chord sheet
                </span>
              </div>
            </div>
          )}

          {/* Setlists tab */}
          {tab === "setlists" && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {/* Create card */}
                <div
                  className="rounded-xl p-5 cursor-pointer transition-all duration-150 flex flex-col items-center justify-center gap-3 min-h-[140px]"
                  style={{ border: "1.5px dashed rgba(255,255,255,0.08)", background: "transparent" }}
                  onMouseEnter={e => { (e.currentTarget as HTMLDivElement).style.borderColor = "rgba(139,92,246,0.4)"; (e.currentTarget as HTMLDivElement).style.background = "rgba(139,92,246,0.05)"; }}
                  onMouseLeave={e => { (e.currentTarget as HTMLDivElement).style.borderColor = "rgba(255,255,255,0.08)"; (e.currentTarget as HTMLDivElement).style.background = "transparent"; }}
                >
                  <div className="w-10 h-10 rounded-full flex items-center justify-center" style={{ background: "rgba(139,92,246,0.12)", color: "#8b5cf6" }}>
                    <IconPlus size={18} />
                  </div>
                  <div className="text-center">
                    <p className="text-sm font-medium" style={{ color: "#94a3b8" }}>New Setlist</p>
                    <p className="text-xs mt-0.5" style={{ color: "#334155" }}>Create a performance set</p>
                  </div>
                </div>

                {filteredSetlists.map(s => <SetlistCard key={s.id} setlist={s} />)}
              </div>
              {filteredSetlists.length === 0 && (
                <div className="py-16 text-center text-sm" style={{ color: "#334155" }}>No setlists match your search.</div>
              )}
            </>
          )}

          {/* Violin / Ragam tab */}
          {tab === "violin" && (
            <>
              {/* Legend strip */}
              <div
                className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 rounded-lg mb-5 text-xs"
                style={{ background: "#0b0d14", border: "1px solid rgba(255,255,255,0.05)" }}
              >
                <span style={{ color: "#334155", letterSpacing: "0.06em", textTransform: "uppercase", fontSize: "10px" }}>Note colours</span>
                {[
                  { label: "Natural / Shuddha", bg: "rgba(255,255,255,0.06)", color: "#e2e8f0", border: "rgba(255,255,255,0.10)" },
                  { label: "Flat / Komal", bg: "rgba(251,146,60,0.12)", color: "#fb923c", border: "rgba(251,146,60,0.25)" },
                  { label: "Sharp / Tivra", bg: "rgba(167,139,250,0.12)", color: "#a78bfa", border: "rgba(167,139,250,0.25)" },
                  { label: "Carnatic variant", bg: "rgba(34,211,238,0.10)", color: "#22d3ee", border: "rgba(34,211,238,0.22)" },
                ].map(({ label, bg, color, border }) => (
                  <span key={label} className="flex items-center gap-1.5">
                    <span className="inline-block w-2.5 h-2.5 rounded" style={{ background: bg, border: `1px solid ${border}` }} />
                    <span style={{ color: "#475569" }}>{label}</span>
                  </span>
                ))}
              </div>

              <div className="flex flex-col gap-2">
                {filteredRagams.length === 0 ? (
                  <div className="py-16 text-center text-sm" style={{ color: "#334155" }}>No ragams match your search.</div>
                ) : (
                  filteredRagams.map(r => <RagamRow key={r.id} ragam={r} />)
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
