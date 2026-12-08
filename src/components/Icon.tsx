import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
export {
  Home01Icon,
  Search01Icon,
  BubbleChatIcon,
  Chat01Icon,
  ArrowUp01Icon,
  ArrowDown01Icon,
  UserIcon,
  FavouriteIcon,
  Comment01Icon,
  Share08Icon,
  PinIcon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  ArrowUp02Icon,
  ArrowUpRight01Icon,
  Location01Icon,
  Mail01Icon,
  InstagramIcon,
  DarkModeIcon,
  Cancel01Icon,
  Briefcase01Icon,
  BookOpen01Icon,
  Camera01Icon,
  Video01Icon,
  Link01Icon,
  Github01Icon,
  Clock01Icon,
  Tick02Icon,
  FilterHorizontalIcon,
  HashtagIcon,
  ArrowUpDownIcon,
  Sorting05Icon,
  ContentWritingIcon,
  Image01Icon,
  PlaySquareIcon,
  Shapes01Icon,
  WorkflowSquare01Icon,
  StarIcon,
  Settings01Icon,
  MoreHorizontalIcon,
  Album02Icon,
  GridViewIcon,
  SquareIcon,
  InformationCircleIcon,
  ShuffleIcon,
  AppleMusicIcon,
  SpotifyIcon,
} from "@hugeicons/core-free-icons";

/* Every icon is decorative: the control around it carries the name. */
export function Icon({
  icon,
  size = 22,
  stroke = 1.6,
  className,
}: {
  icon: IconSvgElement;
  size?: number;
  stroke?: number;
  className?: string;
}) {
  return (
    <HugeiconsIcon
      icon={icon}
      size={size}
      strokeWidth={stroke}
      className={className}
      aria-hidden="true"
      focusable="false"
    />
  );
}
