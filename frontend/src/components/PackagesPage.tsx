import { useState, useEffect } from 'react';
import { Sparkles, ArrowRight } from 'lucide-react';
import { Product } from '@/types';
import { ProductCard } from './ProductCard';
import { api } from '@/services/api';

interface PackagesPageProps {
  onAddToCart: (product: Product, colorIdx: number, size: string) => void;
  onBackHome: () => void;
}

export function PackagesPage({ onAddToCart, onBackHome }: PackagesPageProps) {
  const [packages, setPackages] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    let active = true;
    setLoading(true);
    api.getProducts().then((data) => {
      if (active) {
        setPackages(data.filter((p) => p.category === 'package'));
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="pt-28 pb-20 min-h-screen bg-cream">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Back button */}
        <button
          onClick={onBackHome}
          className="inline-flex items-center gap-2 text-burgundy/70 hover:text-burgundy font-cairo text-sm font-medium mb-6 transition-colors"
        >
          <ArrowRight size={16} />
          <span>العودة للرئيسية</span>
        </button>

        {/* Header Banner */}
        <div className="bg-gradient-to-br from-burgundy via-burgundy-600 to-burgundy-800 rounded-3xl p-8 sm:p-12 text-center text-cream shadow-lift mb-12 relative overflow-hidden">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-gold/20 border border-gold/40 text-gold text-xs sm:text-sm font-cairo font-bold mb-4">
            <Sparkles size={16} />
            <span>عروض التوفير والباكدجات المتكاملة</span>
          </div>
          <h1 className="font-cairo font-bold text-2xl sm:text-4xl lg:text-5xl mb-3">
            باكدجات مَيّ المميزة
          </h1>
          <p className="font-cairo text-cream/80 text-sm sm:text-base max-w-2xl mx-auto leading-relaxed">
            اجمعي بين الأناقة والراحة في باقة واحدة متكاملة (إسدالات، فساتين، ومصليات) بأسعار حصرية وتوفير أكبر.
          </p>
        </div>

        {/* Packages Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="bg-surface rounded-2xl border border-edge overflow-hidden animate-pulse"
              >
                <div className="aspect-square bg-cream" />
                <div className="p-5 space-y-3">
                  <div className="h-5 bg-cream rounded w-3/4" />
                  <div className="h-4 bg-cream rounded w-1/2" />
                  <div className="h-10 bg-cream rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : packages.length === 0 ? (
          <div className="bg-surface rounded-3xl border border-edge p-12 text-center shadow-soft">
            <Sparkles size={36} className="text-gold mx-auto mb-3" />
            <h3 className="font-cairo font-bold text-burgundy text-lg mb-2">
              قريباً.. باقات وعروض جديدة!
            </h3>
            <p className="font-cairo text-burgundy/60 text-sm mb-6">
              نجهّز لكِ حالياً مجموعة مميزة من الباكدجات المتكاملة بأفضل الأسعار.
            </p>
            <button
              onClick={onBackHome}
              className="px-6 py-3 rounded-full bg-burgundy text-cream font-cairo font-bold text-sm hover:bg-burgundy-600 transition-colors"
            >
              تصفّحي باقي التشكيلة
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {packages.map((pkg) => (
              <ProductCard
                key={pkg.id}
                product={pkg}
                onAddToCart={onAddToCart}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}