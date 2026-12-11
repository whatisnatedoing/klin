import { Hero } from '@/components/sections/Hero';
import { Bento, ProductTour, World } from '@/components/sections/Body';
import { Faqs, Download } from '@/components/sections/Closing';

export default function Home() {
  return (
    <>
      <Hero />
      <ProductTour />
      <Bento />
      <World />
      <Faqs />
      <Download />
    </>
  );
}
