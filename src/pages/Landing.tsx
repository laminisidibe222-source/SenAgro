import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import Hero from "../sections/Hero";
import PhotoToSoil from "../sections/PhotoToSoil";
import ProblemSolution from "../sections/ProblemSolution";
import LandIntel from "../sections/LandIntel";
import CropGallery from "../sections/CropGallery";
import SocialProof from "../sections/SocialProof";
import CTASection from "../sections/CTASection";

export default function Landing() {
  return (
    <div className="grain bg-page soil-dots min-h-screen text-ink">
      <Navbar />
      <main>
        <Hero />
        <PhotoToSoil />
        <ProblemSolution />
        <LandIntel />
        <CropGallery />
        <SocialProof />
        <CTASection />
      </main>
      <Footer />
    </div>
  );
}
