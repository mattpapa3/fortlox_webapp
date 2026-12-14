import Navbar from '@/components/Navbar';
import HeroSection from '@/components/HeroSection';
import Footer from '@/components/Footer';
import ComingSoon from '@/components/ComingSoon';
import { COMING_SOON } from '@/utils/comingSoon';

export default function HomePage() {
  if (COMING_SOON) return <ComingSoon />;
  return (
    <main>
      <Navbar />
      <HeroSection />
      <Footer />
    </main>
  );
}