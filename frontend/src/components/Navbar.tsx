import { useState, useEffect } from 'react';
import { ShoppingBag, Package, Menu, X, Sparkles } from 'lucide-react';
import { Category } from '@/types';

interface NavbarProps {
  cartCount: number;
  onCartClick: () => void;
  onTrackClick: () => void;
  onCategorySelect: (cat: Category) => void;
  activeCategory: Category;
  currentRoute: string;
  onNavigate: (path: string) => void;
}

const LOGO_CANDIDATES = ['/logo.jpeg', '/logo.jpg', '/logo.png', '/logo.webp'];

export function Navbar({
  cartCount,
  onCartClick,
  onTrackClick,
  onCategorySelect,
  activeCategory,
  currentRoute,
  onNavigate,
}: NavbarProps) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [logoCandidateIdx, setLogoCandidateIdx] = useState(0);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const categories: { key: 'all' | 'esdala' | 'dress'; label: string }[] = [
    { key: 'all', label: 'الكل' },
    { key: 'esdala', label: 'إسدالات' },
    { key: 'dress', label: 'فساتين' },
  ];

  const isPackagesPage = currentRoute.startsWith('/packages');
  const hasLogoImage = logoCandidateIdx < LOGO_CANDIDATES.length;

  const handleNav = (cat: 'all' | 'esdala' | 'dress') => {
    onCategorySelect(cat);
    setMobileOpen(false);
    if (isPackagesPage) {
      onNavigate('/');
      setTimeout(() => {
        const el = document.getElementById('catalog');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    } else {
      const el = document.getElementById('catalog');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handlePackagesClick = () => {
    setMobileOpen(false);
    onNavigate('/packages');
  };

  const handleLogoClick = () => {
    setMobileOpen(false);
    if (isPackagesPage) {
      onNavigate('/');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <nav
      className={`fixed top-0 inset-x-0 z-40 transition-all duration-300 ${
        scrolled
          ? 'bg-cream/95 backdrop-blur-md shadow-soft py-3'
          : 'bg-cream/80 backdrop-blur-sm py-5'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-2 sm:gap-4">
          <button
            onClick={handleLogoClick}
            className="flex items-center gap-2.5 sm:gap-3 shrink-0"
          >
            {hasLogoImage ? (
              <img
                src={LOGO_CANDIDATES[logoCandidateIdx]}
                alt="مَيّ | MAI ESDALA & DRESSES"
                onError={() => setLogoCandidateIdx((prev) => prev + 1)}
                className="w-11 h-11 sm:w-12 sm:h-12 rounded-full object-cover shadow-soft border border-gold/40 bg-surface"
              />
            ) : (
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-burgundy text-cream flex items-center justify-center shadow-soft border border-gold/40">
                <span className="font-playfair text-xl font-bold">M</span>
              </div>
            )}
            <div className="text-right leading-none">
              <h1 className="font-cairo font-bold text-burgundy text-lg sm:text-xl">
                مَيّ
              </h1>
              <p className="font-playfair text-gold text-[10px] sm:text-xs tracking-widest">
                MAI ESDALA &amp; DRESSES
              </p>
            </div>
          </button>

          <div className="hidden md:flex items-center gap-1">
            {categories.map((cat) => (
              <button
                key={cat.key}
                onClick={() => handleNav(cat.key)}
                className={`px-5 py-2.5 rounded-full text-sm font-cairo font-medium transition-all duration-200 ${
                  !isPackagesPage && activeCategory === cat.key
                    ? 'bg-burgundy text-cream shadow-soft'
                    : 'text-burgundy hover:bg-rose-100'
                }`}
              >
                {cat.label}
              </button>
            ))}

            <button
              onClick={handlePackagesClick}
              className={`flex items-center gap-1.5 px-5 py-2.5 rounded-full text-sm font-cairo font-bold transition-all duration-200 ${
                isPackagesPage
                  ? 'bg-burgundy text-cream shadow-soft'
                  : 'text-burgundy bg-gold/15 hover:bg-gold/25 border border-gold/40'
              }`}
            >
              <Sparkles
                size={15}
                className={isPackagesPage ? 'text-gold' : 'text-gold-600'}
              />
              <span>الباكدجات</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <button
              onClick={onTrackClick}
              className="hidden sm:flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-cairo font-medium text-burgundy hover:bg-rose-100 transition-colors"
            >
              <Package size={18} />
              <span>تتبع طلبك</span>
            </button>

            {/* زرار الباكجات ظاهر في شريط الموبايل */}
            <button
              onClick={handlePackagesClick}
              className={`md:hidden flex items-center gap-1 px-3 py-2 rounded-full text-xs font-cairo font-bold transition-colors ${
                isPackagesPage
                  ? 'bg-burgundy text-cream shadow-soft'
                  : 'bg-gold/15 text-burgundy hover:bg-gold/25 border border-gold/40'
              }`}
            >
              <Sparkles
                size={13}
                className={isPackagesPage ? 'text-gold' : 'text-gold-600'}
              />
              <span>الباكدجات</span>
            </button>

            <button
              onClick={onCartClick}
              className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-burgundy text-cream flex items-center justify-center shadow-soft hover:bg-burgundy-600 transition-colors"
              aria-label="السلة"
            >
              <ShoppingBag size={19} />
              {cartCount > 0 && (
                <span className="absolute -top-1 -left-1 min-w-5 h-5 px-1 rounded-full bg-gold text-burgundy text-xs font-cairo font-bold flex items-center justify-center animate-scale-in">
                  {cartCount}
                </span>
              )}
            </button>

            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="md:hidden w-10 h-10 rounded-full border border-edge text-burgundy flex items-center justify-center"
              aria-label="القائمة"
            >
              {mobileOpen ? <X size={19} /> : <Menu size={19} />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="md:hidden mt-3 pb-2 animate-fade-in">
            <div className="flex flex-col gap-1 bg-surface rounded-2xl p-2 shadow-card border border-edge">
              {categories.map((cat) => (
                <button
                  key={cat.key}
                  onClick={() => handleNav(cat.key)}
                  className={`px-4 py-3 rounded-xl text-right text-sm font-cairo font-medium transition-colors ${
                    !isPackagesPage && activeCategory === cat.key
                      ? 'bg-burgundy text-cream'
                      : 'text-burgundy hover:bg-rose-100'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
              <button
                onClick={handlePackagesClick}
                className={`px-4 py-3 rounded-xl text-right text-sm font-cairo font-bold transition-colors flex items-center gap-2 ${
                  isPackagesPage
                    ? 'bg-burgundy text-cream'
                    : 'bg-gold/15 text-burgundy hover:bg-gold/25'
                }`}
              >
                <Sparkles size={16} className="text-gold-600" />
                الباكدجات
              </button>
              <button
                onClick={() => {
                  onTrackClick();
                  setMobileOpen(false);
                }}
                className="px-4 py-3 rounded-xl text-right text-sm font-cairo font-medium text-burgundy hover:bg-rose-100 transition-colors flex items-center gap-2"
              >
                <Package size={18} />
                تتبع طلبك
              </button>
            </div>
          </div>
        )}
      </div>
    </nav>
  );
}