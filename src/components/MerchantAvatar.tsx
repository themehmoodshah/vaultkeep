import {
  Cloud,
  Dumbbell,
  Film,
  Home,
  Laptop,
  Layers,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import type { VaultCategory } from '../types';

interface MerchantAvatarProps {
  merchant: string;
  category: VaultCategory;
  accentColor?: string;
  size?: 'sm' | 'md';
}

const CATEGORY_COLORS: Record<VaultCategory, string> = {
  Electronics: '#0F766E',
  'Home & Appliances': '#1D4ED8',
  Entertainment: '#DC2626',
  Productivity: '#0284C7',
  'Fitness & Health': '#059669',
  'Cloud & Storage': '#2563EB',
  'Retail & Fashion': '#D97706',
  Other: '#475569',
};

const FALLBACK_COLORS = [
  '#0F766E',
  '#0284C7',
  '#D97706',
  '#DC2626',
  '#7C3AED',
  '#059669',
  '#334155',
];

function pickCategoryColor(category: string): string {
  if (CATEGORY_COLORS[category]) return CATEGORY_COLORS[category];
  let hash = 0;
  for (let i = 0; i < category.length; i += 1) {
    hash = (hash * 31 + category.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_COLORS[hash % FALLBACK_COLORS.length];
}

export function MerchantAvatar({
  merchant,
  category,
  accentColor,
  size = 'md',
}: MerchantAvatarProps) {
  const color = accentColor || pickCategoryColor(category);
  const dim = size === 'sm' ? 'h-9 w-9 rounded-xl' : 'h-11 w-11 rounded-2xl';
  const iconSize = size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';

  const getIcon = () => {
    switch (category) {
      case 'Electronics':
        return <Laptop className={iconSize} />;
      case 'Home & Appliances':
        return <Home className={iconSize} />;
      case 'Entertainment':
        return <Film className={iconSize} />;
      case 'Productivity':
        return <Layers className={iconSize} />;
      case 'Fitness & Health':
        return <Dumbbell className={iconSize} />;
      case 'Cloud & Storage':
        return <Cloud className={iconSize} />;
      case 'Retail & Fashion':
        return <ShoppingBag className={iconSize} />;
      default:
        return <Sparkles className={iconSize} />;
    }
  };

  return (
    <div
      className={`${dim} shrink-0 flex items-center justify-center text-white font-semibold shadow-sm`}
      style={{ backgroundColor: color }}
      aria-label={`${merchant} icon`}
    >
      {getIcon()}
    </div>
  );
}
