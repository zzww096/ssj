import { useState } from 'react';
import { Header, type ActiveView } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { RootSection } from './components/RootSection';
import { FreezeSection } from './components/FreezeSection';
import { AiSupportSection } from './components/AiSupportSection';
import { ToolsSection } from './components/ToolsSection';
import { Footer } from './components/Footer';
import { BookingModal } from './components/BookingModal';

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('overview');
  const [bookingOpen, setBookingOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      <Header
        activeView={activeView}
        onSelectView={setActiveView}
        onOpenBooking={() => setBookingOpen(true)}
      />
      <main className="flex-1">
        {activeView === 'overview' && (
          <HeroSection onSelectView={setActiveView} />
        )}
        {activeView === 'root' && <RootSection />}
        {activeView === 'freeze' && <FreezeSection />}
        {activeView === 'ai-support' && <AiSupportSection />}
        {activeView === 'tools' && <ToolsSection />}
      </main>
      <Footer onSelectView={setActiveView} />
      <BookingModal
        isOpen={bookingOpen}
        onClose={() => setBookingOpen(false)}
      />
    </div>
  );
}
