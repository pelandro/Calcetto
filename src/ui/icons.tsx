// un file per icona: importandole dal pacchetto intero l'app si porterebbe dietro tutto l'archivio
import ArrowLeftRight from 'lucide-react-native/icons/arrow-left-right';
import Bell from 'lucide-react-native/icons/bell';
import CalendarPlus from 'lucide-react-native/icons/calendar-plus';
import Check from 'lucide-react-native/icons/check';
import ChevronDown from 'lucide-react-native/icons/chevron-down';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import Clock from 'lucide-react-native/icons/clock';
import CloudOff from 'lucide-react-native/icons/cloud-off';
import Copy from 'lucide-react-native/icons/copy';
import Crown from 'lucide-react-native/icons/crown';
import Dices from 'lucide-react-native/icons/dices';
import Flame from 'lucide-react-native/icons/flame';
import Flag from 'lucide-react-native/icons/flag';
import History from 'lucide-react-native/icons/history';
import LogOut from 'lucide-react-native/icons/log-out';
import MapPin from 'lucide-react-native/icons/map-pin';
import Medal from 'lucide-react-native/icons/medal';
import Minus from 'lucide-react-native/icons/minus';
import Moon from 'lucide-react-native/icons/moon';
import Pencil from 'lucide-react-native/icons/pencil';
import Play from 'lucide-react-native/icons/play';
import Plus from 'lucide-react-native/icons/plus';
import Repeat from 'lucide-react-native/icons/repeat';
import Scale from 'lucide-react-native/icons/scale';
import Settings from 'lucide-react-native/icons/settings';
import Share2 from 'lucide-react-native/icons/share-2';
import Eye from 'lucide-react-native/icons/eye';
import Lock from 'lucide-react-native/icons/lock';
import Shield from 'lucide-react-native/icons/shield';
import Star from 'lucide-react-native/icons/star';
import Sun from 'lucide-react-native/icons/sun';
import SunMoon from 'lucide-react-native/icons/sun-moon';
import Trash2 from 'lucide-react-native/icons/trash-2';
import Trophy from 'lucide-react-native/icons/trophy';
import UserPlus from 'lucide-react-native/icons/user-plus';
import Users from 'lucide-react-native/icons/users';
import Wallet from 'lucide-react-native/icons/wallet';
import X from 'lucide-react-native/icons/x';
import Svg, { Circle, Path } from 'react-native-svg';
import type { ComponentType } from 'react';

interface IconProps { size?: number; color?: string }

/** Pallone: il gol, ovunque compaia un gol. */
const Ball = ({ size = 20, color = '#fff' }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Circle cx={12} cy={12} r={9.5} stroke={color} strokeWidth={1.8} fill="none" />
    <Path d="M12 7.2l4.4 3.2-1.7 5.1H9.3l-1.7-5.1z" fill={color} />
    <Path d="M12 7.2V2.8M16.4 10.4l4.3-1.5M14.7 15.5l2.7 3.8M9.3 15.5l-2.7 3.8M7.6 10.4L3.3 8.9" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
  </Svg>
);

/** Scarpino: l'assist. */
const Boot = ({ size = 20, color = '#fff' }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M3 6.5c2.6 1.6 4.6 1.4 6.2-.5l4.6 5.4c1.4 1.6 6.9 1.7 7.2 5H3.6C2.6 13 3.4 9.800 3 6.500z" />
    <Path d="M11.300 11.300l1.700-1.400M5 16.400v2.400M9.500 16.400v2.400M14 16.400v2.400M18.500 16.400v2.400" />
  </Svg>
);

const map = {
  ball: Ball, boot: Boot, swap: ArrowLeftRight, bell: Bell, calendarPlus: CalendarPlus, check: Check, down: ChevronDown, right: ChevronRight,
  clock: Clock, offline: CloudOff, copy: Copy, crown: Crown, dice: Dices, eye: Eye, flag: Flag, flame: Flame, history: History, lock: Lock, logout: LogOut, pin: MapPin, medal: Medal,
  minus: Minus, moon: Moon, edit: Pencil, play: Play, plus: Plus, repeat: Repeat, scale: Scale, settings: Settings, share: Share2, shield: Shield, star: Star,
  sun: Sun, auto: SunMoon, trash: Trash2, trophy: Trophy, userPlus: UserPlus, users: Users, wallet: Wallet, close: X,
} satisfies Record<string, ComponentType<IconProps>>;

export type IconName = keyof typeof map;

export function Icon({ name, size = 20, color }: { name: IconName } & IconProps) {
  const C = map[name] as ComponentType<IconProps & { strokeWidth?: number }>;
  return <C size={size} color={color} strokeWidth={2} />;
}
