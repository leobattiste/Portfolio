export type Kind = "work" | "journal" | "life";
export interface Media {
  src: string;
  alt: string;
  width?: number;
  height?: number;
}
export interface Post {
  slug: string;
  kind: Kind;
  title: string;
  caption: string;
  html: string;
  media: Media[];
  tags: string[];
  details: {
    subtitle?: string;
    role?: string;
    platform?: string;
    status?: string;
    liveUrl?: string;
    sourceUrl?: string;
    link?: string;
    art?: string;
  };
  pinned: boolean;
  sort: number;
  published: boolean;
  date: string;
  likes: number;
  minutes: number;
}
export interface About {
  statement: string;
  html: string;
  portrait: string;
  disciplines: string[];
  expertise?: { title: string; text: string }[];
  approach?: string[];
}
export interface PlaygroundRatio {
  value: number;
  name: string;
  note?: string;
  film: string;
  essay: string[];
  fact: string;
}
export interface Playground {
  title: string;
  intro: string;
  description: string;
  aspect: {
    cardTitle: string;
    cardBlurb: string;
    lead: string;
    description: string;
    notes: string;
    ratios: PlaygroundRatio[];
  };
}
export interface Content {
  posts: Post[];
  about: About;
  playground: Playground;
}
