'use client';
import {ChevronLeft, ChevronRight} from 'lucide-react';
import {ChristmasHero} from './christmas-hero';
import {RoadTripHero} from './road-trip-hero';
import {useHeroCarousel} from './use-hero-carousel';
import './road-trip.css';

const slideLabels = ['Christmas offers', 'Summer road trip'];

export function ChristmasHeroCarousel() {
  const state = useHeroCarousel(slideLabels.length);
  return <section className="campaign-hero-carousel" aria-roledescription="carousel" aria-label="NexAutoParts summer highlights"
    onMouseEnter={() => state.setHovered(true)} onMouseLeave={() => state.setHovered(false)}
    onFocusCapture={() => state.setFocused(true)}
    onBlurCapture={event => {if (!event.currentTarget.contains(event.relatedTarget)) state.setFocused(false);}}
    onTouchStart={state.onTouchStart} onTouchEnd={state.onTouchEnd}
    onKeyDown={event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      state.select(state.activeIndex + (event.key === 'ArrowRight' ? 1 : -1));
    }}>
    <div className="campaign-hero-slides">
      <div className={`campaign-hero-slide ${state.activeIndex === 0 ? 'is-active' : ''}`}
        role="group" aria-roledescription="slide" aria-label="1 of 2: Christmas offers" aria-hidden={state.activeIndex !== 0} inert={state.activeIndex !== 0}>
        <ChristmasHero/>
      </div>
      <div className={`campaign-hero-slide ${state.activeIndex === 1 ? 'is-active' : ''}`}
        role="group" aria-roledescription="slide" aria-label="2 of 2: Summer road trip" aria-hidden={state.activeIndex !== 1} inert={state.activeIndex !== 1}>
        <RoadTripHero/>
      </div>
    </div>
    <button className="campaign-hero-arrow is-previous" type="button" aria-label="Previous slide" onClick={() => state.select(state.activeIndex - 1)}><ChevronLeft size={24} aria-hidden="true"/></button>
    <button className="campaign-hero-arrow is-next" type="button" aria-label="Next slide" onClick={() => state.select(state.activeIndex + 1)}><ChevronRight size={24} aria-hidden="true"/></button>
    <div className="campaign-hero-controls" role="group" aria-label="Hero slide controls">
      {slideLabels.map((label, index) => <button key={label} type="button" aria-label={`Show ${label}`}
        aria-pressed={state.activeIndex === index} onClick={() => state.select(index)}><span/></button>)}
    </div>
  </section>;
}
