import React, { useState } from 'react';
import { Navbar } from './components/Navbar';
import { HeroBanner } from './components/HeroBanner';
import { VRBrainViewer } from './components/VRBrainViewer';
import { DiseaseArticles } from './components/DiseaseArticles';
import { AppointmentScheduler } from './components/AppointmentScheduler';
import { PatientPortal } from './components/PatientPortal';
import { GoogleReviews } from './components/GoogleReviews';
import { PatientExperienceFeedbackModalOrSection } from './components/PatientExperienceFeedback';
import { PatientSuccessStories } from './components/PatientSuccessStories';
import { LatestNeurologyNews } from './components/LatestNeurologyNews';
import { HospitalEventsGallery } from './components/HospitalEventsGallery';
import { HospitalMapLocation } from './components/HospitalMapLocation';
import { SymptomChecker } from './components/SymptomChecker';
import { OpdAdminPortalModal } from './components/OpdAdminPortalModal';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { WhatsAppContactModal } from './components/WhatsAppContactModal';
import { Footer } from './components/Footer';
import { 
  YouTubeIcon, 
  FacebookIcon, 
  openSocialPlatform 
} from './components/SocialMediaModal';
import { playSubtleClickSound } from './utils/audioFeedback';
import { 
  MessageCircle, 
  Phone, 
  AlertTriangle, 
  CheckCircle2, 
  Clock, 
  X,
  Stethoscope,
  Activity,
  ChevronLeft,
  ChevronRight,
  Calendar
} from 'lucide-react';
import { getNextDateString } from './utils/opdSlotUtils';
import { startSilentVisitorTracking } from './utils/visitorTracking';

function MainApp() {
  const { t, language } = useLanguage();
  const { user: firebaseUser } = useAuth();
  const [activeTab, setActiveTab] = useState<string>('patient-portal');
  const [appointmentPrefill, setAppointmentPrefill] = useState<{
    symptoms?: string;
    condition?: string;
  } | null>(null);
  const [isWhatsAppModalOpen, setIsWhatsAppModalOpen] = useState<boolean>(false);
  const [whatsAppDefaultTemplate, setWhatsAppDefaultTemplate] = useState<string>('stroke-emergency');
  const [isEmergencyCallModalOpen, setIsEmergencyCallModalOpen] = useState<boolean>(false);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState<boolean>(false);
  const [isAdminModalOpen, setIsAdminModalOpen] = useState<boolean>(false);
  const [adminInitialTab, setAdminInitialTab] = useState<'fee' | 'counter' | 'appointments' | 'logs' | 'gallery'>('fee');
  const [portalInitialShowBooking, setPortalInitialShowBooking] = useState<boolean>(false);
  const subTabsNavRef = React.useRef<HTMLDivElement>(null);

  // Live OPD Counter state for Today and Tomorrow
  const [opdTodayQuota, setOpdTodayQuota] = useState<{
    date: string;
    total: number;
    booked: number;
    remaining: number;
    isFull: boolean;
  }>(() => {
    const today = new Date().toISOString().split('T')[0];
    return {
      date: today,
      total: 50,
      booked: 0,
      remaining: 50,
      isFull: false
    };
  });

  const [opdTomorrowQuota, setOpdTomorrowQuota] = useState<{
    date: string;
    total: number;
    booked: number;
    remaining: number;
    isFull: boolean;
  } | null>(null);

  // Synchronize live OPD counter
  const refreshOpdCounter = React.useCallback(() => {
    const today = new Date().toISOString().split('T')[0];
    const tomorrow = getNextDateString(today);

    fetch(`/api/opd/status?date=${today}`)
      .then(r => r.json())
      .then(data => {
        if (data && data.adminTotalQuota !== undefined) {
          const total = data.adminTotalQuota;
          const booked = data.bookedCount || 0;
          const remaining = data.remainingCount !== undefined ? data.remainingCount : Math.max(0, total - booked);
          const isFull = remaining <= 0 || Boolean(data.isFull);
          setOpdTodayQuota({
            date: today,
            total,
            booked,
            remaining,
            isFull
          });

          // Fetch tomorrow's status to suggest if today is full
          fetch(`/api/opd/status?date=${tomorrow}`)
            .then(r2 => r2.json())
            .then(tData => {
              if (tData && tData.adminTotalQuota !== undefined) {
                const tTotal = tData.adminTotalQuota;
                const tBooked = tData.bookedCount || 0;
                const tRemaining = tData.remainingCount !== undefined ? tData.remainingCount : Math.max(0, tTotal - tBooked);
                setOpdTomorrowQuota({
                  date: tomorrow,
                  total: tTotal,
                  booked: tBooked,
                  remaining: tRemaining,
                  isFull: tRemaining <= 0 || Boolean(tData.isFull)
                });
              }
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
  }, []);

  const scrollSubTabs = (direction: 'left' | 'right') => {
    if (subTabsNavRef.current) {
      const scrollAmount = 300;
      subTabsNavRef.current.scrollBy({
        left: direction === 'left' ? -scrollAmount : scrollAmount,
        behavior: 'smooth',
      });
    }
  };

  React.useEffect(() => {
    // Keep the doctor photo default: purge any legacy local storage overrides
    if (typeof window !== 'undefined' && localStorage.getItem('sopan_dr_custom_photo')) {
      localStorage.removeItem('sopan_dr_custom_photo');
      window.dispatchEvent(new Event('sopan_photo_updated'));
    }

    const handleQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);

    const handleCustomNav = (e: any) => {
      if (e?.detail) {
        setActiveTab(e.detail);
        window.scrollTo({ top: 380, behavior: 'smooth' });
      }
    };
    window.addEventListener('sopan_navigate_tab', handleCustomNav);

    // Initial fetch and real-time listeners for OPD counter
    refreshOpdCounter();
    const counterInterval = setInterval(refreshOpdCounter, 12000);
    window.addEventListener('sopan_opd_quota_changed', refreshOpdCounter);
    window.addEventListener('sopan_opd_quota_updated', refreshOpdCounter);
    window.addEventListener('storage', refreshOpdCounter);

    return () => {
      clearInterval(counterInterval);
      window.removeEventListener('gmp-quota-exceeded', handleQuota);
      window.removeEventListener('sopan_navigate_tab', handleCustomNav);
      window.removeEventListener('sopan_opd_quota_changed', refreshOpdCounter);
      window.removeEventListener('sopan_opd_quota_updated', refreshOpdCounter);
      window.removeEventListener('storage', refreshOpdCounter);
    };
  }, [refreshOpdCounter]);

  React.useEffect(() => {
    return startSilentVisitorTracking(
      firebaseUser ? () => firebaseUser.getIdToken() : undefined
    );
  }, [firebaseUser]);

  const handleOpenWhatsApp = (template = 'stroke-emergency') => {
    setWhatsAppDefaultTemplate(template);
    setIsWhatsAppModalOpen(true);
  };

  const handleBookFromSymptomChecker = (symptomsSummary: string, suspectedCondition?: string) => {
    setAppointmentPrefill({
      symptoms: symptomsSummary,
      condition: suspectedCondition
    });
    setPortalInitialShowBooking(true);
    setActiveTab('patient-portal');
    window.scrollTo({ top: 380, behavior: 'smooth' });
  };

  const subTabs = [
    { id: 'patient-portal', label: language === 'mr' ? 'रुग्ण पोर्टल' : 'Patient Portal' },
    { id: 'symptom-checker', label: t('nav.symptom_checker') },
    { id: 'location', label: t('nav.location') },
    { id: 'stories', label: t('nav.stories') },
    { id: 'gallery', label: t('nav.gallery') },
    { id: 'news', label: t('nav.news') },
    { id: 'reviews', label: t('nav.reviews') },
    { id: 'patient-feedback', label: t('nav.feedback') },
    { id: 'vr-brain', label: t('nav.vr_brain') },
    { id: 'diseases', label: t('nav.diseases') },
  ];

  return (
    <div className="min-h-screen bg-[#F6F3EE] text-[#27231E] flex flex-col font-sans antialiased selection:bg-[#8E5B3E] selection:text-white overflow-x-clip">
      {/* Google Maps Quota Warning Banner (GHP Compliance) */}
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Top Navigation */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenWhatsApp={() => handleOpenWhatsApp('stroke-emergency')}
        onOpenEmergencyCall={() => setIsEmergencyCallModalOpen(true)}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-6 sm:space-y-8 min-w-0">
        {/* Hero Banner (Always visible or contextual) */}
        <HeroBanner
          onNavigate={(tab) => {
            if (tab === 'appointments' || tab === 'patient-portal') {
              setPortalInitialShowBooking(true);
              setActiveTab('patient-portal');
              window.dispatchEvent(new CustomEvent('sopan_open_booking'));
            } else {
              setActiveTab(tab);
            }
            window.scrollTo({ top: 380, behavior: 'smooth' });
          }}
          onOpenWhatsApp={() => handleOpenWhatsApp('book-appointment')}
        />

        {/* Dynamic Section Navigation / Sub-tabs (Touch-friendly & easily scrollable with buttons & mouse wheel on PC) */}
        <div className="relative group w-full min-w-0">
          {/* PC Left Scroll Arrow Button */}
          <button
            type="button"
            onClick={() => scrollSubTabs('left')}
            className="hidden sm:flex absolute -left-3 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-[#FAF7F2] hover:bg-white text-[#342E28] border border-[#D5CDBC] shadow-md items-center justify-center transition-all opacity-85 hover:opacity-100 hover:scale-110 cursor-pointer"
            aria-label="Scroll left options"
            title="Scroll options left"
          >
            <ChevronLeft className="w-4 h-4 stroke-[2.5]" />
          </button>

          {/* Sub-tabs horizontal scroll container */}
          <div
            ref={subTabsNavRef}
            onWheel={(e) => {
              if (e.deltaY !== 0 && subTabsNavRef.current) {
                // Allows standard PC mouse wheel to scroll horizontally smoothly
                subTabsNavRef.current.scrollLeft += e.deltaY;
              }
            }}
            className="custom-horizontal-scrollbar overflow-x-auto flex-nowrap whitespace-nowrap scroll-smooth bg-[#FAF7F2] border border-[#E6E0D4] rounded-2xl p-1.5 sm:p-2 shadow-xs flex items-center gap-1 sm:gap-1.5 w-full min-w-0"
          >
            {subTabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                }}
                className={`touch-friendly-btn px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all shrink-0 cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-[#342E28] text-white shadow-xs font-bold'
                    : 'text-[#635E56] hover:text-[#27231E] hover:bg-[#EFE9DF]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* PC Right Scroll Arrow Button */}
          <button
            type="button"
            onClick={() => scrollSubTabs('right')}
            className="hidden sm:flex absolute -right-3 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-[#FAF7F2] hover:bg-white text-[#342E28] border border-[#D5CDBC] shadow-md items-center justify-center transition-all opacity-85 hover:opacity-100 hover:scale-110 cursor-pointer"
            aria-label="Scroll right options"
            title="Scroll options right"
          >
            <ChevronRight className="w-4 h-4 stroke-[2.5]" />
          </button>
        </div>

        {/* View Switcher Container */}
        <div className="transition-opacity duration-200">
          {activeTab === 'symptom-checker' && (
            <SymptomChecker
              onBookAppointment={handleBookFromSymptomChecker}
              onOpenWhatsApp={(customMsg) => {
                if (customMsg) {
                  const encoded = encodeURIComponent(customMsg);
                  window.open(`https://wa.me/919405545521?text=${encoded}`, '_blank');
                } else {
                  handleOpenWhatsApp('stroke-emergency');
                }
              }}
              onExploreVR={(hotspotId) => {
                setActiveTab('vr-brain');
                window.scrollTo({ top: 380, behavior: 'smooth' });
              }}
            />
          )}
          {activeTab === 'location' && (
            <HospitalMapLocation
              onBookConsultation={() => {
                setActiveTab('appointments');
                window.scrollTo({ top: 380, behavior: 'smooth' });
              }}
              onOpenWhatsApp={() => handleOpenWhatsApp('book-appointment')}
            />
          )}
          {activeTab === 'stories' && (
            <PatientSuccessStories
              onBookAppointment={() => {
                setActiveTab('appointments');
                window.scrollTo({ top: 400, behavior: 'smooth' });
              }}
              onOpenReviews={() => {
                setActiveTab('reviews');
                window.scrollTo({ top: 400, behavior: 'smooth' });
              }}
              onOpenWhatsApp={() => handleOpenWhatsApp('book-appointment')}
            />
          )}
          {activeTab === 'gallery' && (
            <HospitalEventsGallery
              onBookConsultation={() => {
                setActiveTab('appointments');
                window.scrollTo({ top: 350, behavior: 'smooth' });
              }}
              onOpenWhatsApp={() => handleOpenWhatsApp('book-appointment')}
            />
          )}
          {activeTab === 'news' && (
            <LatestNeurologyNews
              onBookConsultation={() => {
                setActiveTab('appointments');
                window.scrollTo({ top: 350, behavior: 'smooth' });
              }}
              onOpenWhatsApp={() => handleOpenWhatsApp('book-appointment')}
            />
          )}
          {activeTab === 'vr-brain' && <VRBrainViewer />}
          {activeTab === 'diseases' && (
            <DiseaseArticles
              onOpenVRForArticle={() => {
                setActiveTab('vr-brain');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onBookConsultationForDisease={() => {
                setActiveTab('patient-portal');
                window.scrollTo({ top: 350, behavior: 'smooth' });
              }}
            />
          )}
          {(activeTab === 'patient-portal' || activeTab === 'appointments') && (
            <PatientPortal
              initialShowBookingForm={portalInitialShowBooking}
              prefillSymptoms={appointmentPrefill?.symptoms}
              prefillCondition={appointmentPrefill?.condition}
              onBookNewAppointment={() => {
                setPortalInitialShowBooking(true);
                window.dispatchEvent(new CustomEvent('sopan_open_booking'));
              }}
            />
          )}
          {activeTab === 'reviews' && <GoogleReviews />}
          {activeTab === 'patient-feedback' && (
            <PatientExperienceFeedbackModalOrSection
              onViewGoogleReviews={() => {
                setActiveTab('reviews');
                window.scrollTo({ top: 380, behavior: 'smooth' });
              }}
            />
          )}
        </div>
      </main>

      {/* OPD Admin Portal Modal for Instant Home Fee & Quota Changes */}
      <OpdAdminPortalModal
        isOpen={isAdminModalOpen}
        initialTab={adminInitialTab}
        onClose={() => setIsAdminModalOpen(false)}
      />

      {/* Persistent Floating Quick Dock (Social Media & WhatsApp) */}
      <div className="fixed bottom-6 right-6 z-40 flex flex-col items-end gap-2.5">
        {/* Floating Social Media Buttons Pill - Direct to App, No Header Clutter */}
        <div 
          className="flex items-center gap-2 p-1.5 rounded-full bg-[#27231E]/95 hover:bg-[#27231E] backdrop-blur-md shadow-2xl border border-white/20 transition-all select-none"
          title="Official Social Media: Dr. Sanjay Varade & Sopan Hospital"
        >
          {/* YouTube Floating Logo */}
          <button
            type="button"
            id="floating-btn-youtube"
            onClick={() => {
              playSubtleClickSound();
              openSocialPlatform('youtube');
            }}
            className="w-8.5 h-8.5 rounded-full bg-white hover:bg-red-50 text-red-600 flex items-center justify-center transition-transform hover:scale-110 active:scale-95 shadow-xs cursor-pointer group"
            title="Open Dr. Sanjay Varade YouTube Channel (@dr.sanjayvarade5339) in YouTube App"
            aria-label="YouTube Channel"
          >
            <YouTubeIcon className="w-4.5 h-4.5 group-hover:scale-110 transition-transform" />
          </button>

          {/* Facebook Floating Logo */}
          <button
            type="button"
            id="floating-btn-facebook"
            onClick={() => {
              playSubtleClickSound();
              openSocialPlatform('facebook');
            }}
            className="w-8.5 h-8.5 rounded-full bg-white hover:bg-blue-50 text-[#1877F2] flex items-center justify-center transition-transform hover:scale-110 active:scale-95 shadow-xs cursor-pointer group"
            title="Open Sopan Hospital Facebook Page (/sopanhospitalnashik) in Facebook App"
            aria-label="Facebook Page"
          >
            <FacebookIcon className="w-4.5 h-4.5 group-hover:scale-110 transition-transform" />
          </button>
        </div>

        {/* Floating Real-Time OPD Counter Button */}
        {(() => {
          const isTodayFull = opdTodayQuota ? (opdTodayQuota.isFull || opdTodayQuota.remaining <= 0) : false;
          const isTomorrowAvailable = opdTomorrowQuota ? (!opdTomorrowQuota.isFull && opdTomorrowQuota.remaining > 0) : true;
          const todayRemaining = opdTodayQuota ? opdTodayQuota.remaining : 50;
          const tomorrowRemaining = opdTomorrowQuota ? opdTomorrowQuota.remaining : 50;

          const handleFloatingOpdCounterClick = () => {
            playSubtleClickSound();
            const targetDate = (isTodayFull && isTomorrowAvailable && opdTomorrowQuota)
              ? opdTomorrowQuota.date
              : (opdTodayQuota?.date || new Date().toISOString().split('T')[0]);

            setActiveTab('patient-portal');
            setTimeout(() => {
              window.dispatchEvent(new CustomEvent('sopan_open_booking', { detail: { date: targetDate } }));
              window.scrollTo({ top: 380, behavior: 'smooth' });
            }, 100);
          };

          return (
            <button
              id="btn-floating-opd-counter"
              type="button"
              onClick={handleFloatingOpdCounterClick}
              className={`group relative px-4 py-3 rounded-full shadow-2xl flex items-center gap-2.5 transition-all transform hover:scale-105 active:scale-95 animate-subtle-pulse cursor-pointer border ${
                isTodayFull
                  ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-700/40 border-rose-300/40'
                  : 'bg-[#8E5B3E] hover:bg-[#784A31] text-white shadow-amber-950/40 border-amber-300/30'
              }`}
              title={
                isTodayFull
                  ? `Today's OPD is full. Click to book for tomorrow (${tomorrowRemaining} slots available).`
                  : `OPD Appointments: ${todayRemaining} slots left today. Click to book.`
              }
            >
              {isTodayFull ? (
                <>
                  <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-amber-300 border-2 border-white rounded-full animate-ping" />
                  <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-amber-400 border-2 border-white rounded-full" />
                  <Calendar className="w-5 h-5 fill-white/20 text-white shrink-0" />
                  <div className="text-xs font-bold flex items-center gap-1.5 pr-1">
                    <span className="bg-rose-800/90 px-1.5 py-0.5 rounded text-[10px] uppercase font-black tracking-wide">
                      Today Full
                    </span>
                    {isTomorrowAvailable ? (
                      <span>
                        <span className="hidden xs:inline">Tomorrow: </span>
                        <span className="font-extrabold text-amber-200">{tomorrowRemaining}</span> Left
                      </span>
                    ) : (
                      <span>Check Portal</span>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-emerald-400 border-2 border-white rounded-full animate-ping" />
                  <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-emerald-500 border-2 border-white rounded-full" />
                  <Calendar className="w-5 h-5 text-amber-200 fill-amber-200/20 shrink-0" />
                  <span className="text-xs font-bold pr-1">
                    OPD: <span className="font-extrabold text-amber-200">{todayRemaining}</span> Left
                  </span>
                </>
              )}
            </button>
          );
        })()}

        {/* Floating WhatsApp Help Desk Button */}
        <button
          id="btn-floating-whatsapp"
          onClick={() => {
            playSubtleClickSound();
            handleOpenWhatsApp('stroke-emergency');
          }}
          className="group relative px-4 py-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-full shadow-2xl shadow-emerald-700/40 flex items-center gap-2.5 transition-all transform hover:scale-105 active:scale-95 animate-subtle-pulse cursor-pointer"
        >
          <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-rose-500 border-2 border-white rounded-full animate-ping" />
          <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-rose-500 border-2 border-white rounded-full" />
          <MessageCircle className="w-5 h-5 fill-white" />
          <span className="text-xs font-bold hidden sm:inline pr-1">
            WhatsApp: 9405545521
          </span>
        </button>
      </div>

      {/* WhatsApp Modal */}
      <WhatsAppContactModal
        isOpen={isWhatsAppModalOpen}
        onClose={() => setIsWhatsAppModalOpen(false)}
        defaultTemplate={whatsAppDefaultTemplate}
      />

      {/* Emergency Stroke Call Modal */}
      {isEmergencyCallModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full border border-slate-200 shadow-2xl p-6 sm:p-8 space-y-5 text-center">
            <div className="w-14 h-14 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-8 h-8" />
            </div>

            <div>
              <div className="text-xs font-black uppercase tracking-wider text-rose-600 mb-1">
                24/7 Stroke Rapid Response Protocol
              </div>
              <h3 className="text-xl font-black text-slate-900">
                Sopan Hospital & Neurology Institute
              </h3>
              <p className="text-[11px] font-semibold text-cyan-800 mt-0.5">
                Shrihari Kute Marg, Near Sandip Hotel, Mumbai Naka, Nashik - 422001
              </p>
              <p className="text-[11px] text-slate-500 font-medium">
                Chief Consultant: Dr. Sanjay Sopan Varade MD, DM Neuro
              </p>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                If the patient exhibits sudden facial droop, arm weakness, or slurred speech, 
                every minute saves 1.9 million neurons. The emergency acute stroke team is on standby 24/7.
              </p>
            </div>

            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-xs text-slate-700 text-left space-y-1.5">
              <div className="flex items-center gap-2 text-emerald-700 font-bold">
                <CheckCircle2 className="w-4 h-4" />
                <span>Biplane Angiography & Thrombolysis: ACTIVE</span>
              </div>
              <div className="flex items-center gap-2 text-slate-600">
                <Clock className="w-4 h-4" />
                <span>Door-To-Needle Target: &lt; 25 Minutes</span>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <a
                href="tel:02532317364"
                className="w-full py-3.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm shadow-lg shadow-red-600/30 flex items-center justify-center gap-2 transition-colors"
              >
                <Phone className="w-4 h-4" />
                Call Stroke Hotline: 0253 2317364
              </a>

              <button
                onClick={() => {
                  setIsEmergencyCallModalOpen(false);
                  handleOpenWhatsApp('stroke-emergency');
                }}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                Alert Triage Team via WhatsApp (9405545521)
              </button>

              <button
                onClick={() => setIsEmergencyCallModalOpen(false)}
                className="w-full py-2 rounded-xl text-slate-500 hover:bg-slate-100 text-xs font-semibold"
              >
                Close Window
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <Footer
        onNavigate={(tab) => {
          setActiveTab(tab);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenWhatsApp={() => handleOpenWhatsApp('book-appointment')}
      />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <LanguageProvider>
        <MainApp />
      </LanguageProvider>
    </AuthProvider>
  );
}
