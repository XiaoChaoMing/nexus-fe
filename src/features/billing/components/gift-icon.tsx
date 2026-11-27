import {
  CakeIcon,
  CarIcon,
  CastleIcon,
  CrownIcon,
  FlameIcon,
  Flower2Icon,
  DiamondIcon,
  GiftIcon,
  HeartIcon,
  PartyPopperIcon,
  RocketIcon,
  StarIcon,
  TrophyIcon,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'

type GiftIconKey = 'heart' | 'rose' | 'star' | 'fire' | 'clap' | 'cake' | 'diamond' | 'crown' | 'trophy' | 'rocket' | 'car' | 'castle'

/** The fixed icon set gift items pick from (TSD donate §4.2 `GiftIcons`), same mapping as nexuslive-admin; unknown keys get the gift box. */
const GIFT_ICONS: Record<GiftIconKey, LucideIcon> = {
  heart: HeartIcon,
  rose: Flower2Icon,
  star: StarIcon,
  fire: FlameIcon,
  clap: PartyPopperIcon,
  cake: CakeIcon,
  diamond: DiamondIcon,
  crown: CrownIcon,
  trophy: TrophyIcon,
  rocket: RocketIcon,
  car: CarIcon,
  castle: CastleIcon,
}

export function GiftItemIcon({ icon, className }: { icon: string; className?: string }) {
  const Icon = Object.hasOwn(GIFT_ICONS, icon) ? GIFT_ICONS[icon as GiftIconKey] : GiftIcon

  return <Icon className={cn('size-5', className)} aria-hidden data-icon={icon} />
}
