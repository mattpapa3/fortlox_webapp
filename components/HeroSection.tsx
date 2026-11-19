import Link from "next/link";
import { BOX_SIZES } from "@/utils/boxSizes";
import { getBoxImageSrc } from "@/utils/boxImages";
import BoxFitGallery from "@/components/BoxFitGallery";
import fitStyles from "@/components/BoxFitGallery.module.css";

export default function HeroSection() {
    return (
        <div id="top">
            <section className="hero" aria-labelledby="hero-title">
                <div className="hero-copy">
                    <h1 id="hero-title">Fort Lox</h1>
                    <h2
                        className="simple-title"
                        id="how-title"
                        aria-label="Storage made simple"
                    >
                        <span>Storage</span>
                        <span>Made</span>
                        <span>Simple</span>
                    </h2>
                    <p className="hero-lede">
                        Pack at home, send it to our secure climate controlled storage and get
                        it back when you need it. Storage made simple.{" "}
                    </p>
                    <div className="hero-actions" aria-label="Primary actions">
                        <Link className="button button-primary button-large" href="/orders">
                            Order Fort Lox Boxes
                        </Link>
                        <Link className="button button-secondary button-large" href="#pricing">
                            See Pricing
                        </Link>
                    </div>
                </div>
                <div className="video-reel" aria-label="Fort Lox storage media">
                    <div className="video-stage" role="region" aria-label="Fort Lox storage media">
                        <figure className="video-shell">
                            <img
                                className="video-card"
                                src="/assets/Images/Fort Lox Curbside Pickup.png"
                                alt="Guy delivering box"
                                loading="lazy"
                            />
                        </figure>
                        <figure className="video-shell">
                            <img
                                className="video-card"
                                src="/assets/Images/app_front_page.jpg"
                                alt="App front page"
                                loading="lazy"
                            />
                        </figure>
                        <figure className="video-shell is-active">
                            <video
                                className="video-card"
                                src="/assets/Fort Lox Gif/Fort Lox Gif 1.mp4"
                                autoPlay
                                loop
                                muted
                                playsInline
                            />
                        </figure>
                        <figure className="video-shell">
                            <img
                                className="video-card"
                                src="/assets/Images/forklift_warehouse.jpg"
                                alt="Forklift warehouse"
                                loading="lazy"
                            />
                        </figure>
                        <figure className="video-shell">
                            <img
                                className="video-card"
                                src="/assets/Images/pickup_area.jpg"
                                alt="Pickup area"
                                loading="lazy"
                            />
                        </figure>
                    </div>
                </div>
                <section className="app-launch-hero" aria-label="Download the Fort Lox app">
                    <a
                        className="app-launch-card"
                        href="https://apps.apple.com/us/app/fort-lox-storage/id6834524147"
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Download Fort Lox Storage on the App Store"
                    >
                        <img
                            className="app-launch-logo"
                            src="/assets/App%20Store%20Marketing/fort-lox-storage.png"
                            alt=""
                            aria-hidden="true"
                        />
                        <div className="app-launch-copy">
                            <p className="eyebrow">Now on the App Store</p>
                            <h2 id="app-launch-title">Your storage, right at your fingertips.</h2>
                            <p>Manage your Fort Lox storage from your phone.</p>
                        </div>
                        <img
                            className="app-launch-store-badge"
                            src="/assets/App%20Store%20Marketing/black.svg"
                            alt=""
                            aria-hidden="true"
                        />
                    </a>
                </section>
            </section>
            <section
                className="section section-white"
                id="how-it-works"
                aria-labelledby="how-title"
            >
                <div className="section-heading">
                    <p className="eyebrow">How it works</p>
                </div>
                <div className="steps-grid">
                    <article className="step-card">
                        <img
                            className="step-image"
                            src="/assets/Images/step1_howitworks.jpg"
                            alt="Fort Lox moving boxes ready to pack"
                            loading="lazy"
                        />
                        <span className="step-number">01</span>
                        {/* Delivery temporarily paused: <h3>Order your box delivery and pack</h3> */}
                        <h3>Order your boxes and pack</h3>
                        <p>Order online, pick up your empty boxes curbside, and pack at home.</p>
                    </article>
                    <article className="step-card">
                        <img
                            className="step-image"
                            src="/assets/Images/Fort Lox Box Image.jpg"
                            alt="Fort Lox storage boxes"
                            loading="lazy"
                        />
                        <span className="step-number">02</span>
                        <h3>Record and organize</h3>
                        <p>
                            Record your items on the app and name each box to keep a clean
                            record of what you are storing.
                        </p>
                    </article>
                    <article className="step-card">
                        <img
                            className="step-image"
                            src="/assets/Images/pickup_area.jpg"
                            alt="Fort Lox box for organized storage"
                            loading="lazy"
                        />
                        <span className="step-number">03</span>
                        {/* Delivery temporarily paused. Uncomment to restore.
                        <h3>Request pick up</h3>
                        <p>
                            Request a pick up directly through the app for safe and secure storage on demand.
                        </p>
                        */}
                        <h3>Drop off curbside</h3>
                        <p>Book a 30-minute curbside appointment and drop off your boxes at our facility for safe, climate-controlled storage.</p>
                    </article>
                </div>
            </section>
            <section
                className="section price-band"
                id="pricing"
                aria-labelledby="pricing-title"
            >
                <div className="pricing-intro">
                    <p className="eyebrow">Pricing</p>
                    <h2 id="pricing-title">Flexible storage plan.</h2>
                    <p>Choose your box size and pay a flat monthly price per box.</p>
                </div>
                <div className="box-size-grid" aria-label="Fort Lox box size options">
                    {BOX_SIZES.map(size => (
                        <article key={size.key} className="box-size-card">
                            <img className="box-size-image" src={getBoxImageSrc(size.label)} alt={size.label + ' Fort Lox storage box'} loading="lazy" />
                            <div className="box-size-copy">
                                <h3>{size.label}</h3>
                                <p className="box-size-dimensions">{size.dimensions} in</p>
                                <p>&#36;{size.monthlyPrice} per box / month</p>
                            </div>
                        </article>
                    ))}
                </div>
                <div className="perk-row" aria-label="Included perks">
                    <div className="perk">
                        <span className="perk-icon" aria-hidden="true" />
                        <span>Easy online ordering process</span>
                    </div>
                    <div className="perk">
                        <span className="perk-icon" aria-hidden="true" />
                        <span>Climate controlled storage</span>
                    </div>
                    <div className="perk">
                        <span className="perk-icon" aria-hidden="true" />
                        <span>
                            Free curbside pickup and drop-off
                        </span>
                    </div>
                   
                </div>
            </section>
            <section
                className={fitStyles.section}
                id="fits"
                aria-labelledby="fit-title"
            >
                <div className={`pricing-intro ${fitStyles.heading}`}>
                    <p className="eyebrow">Find your perfect fit</p>
                    <h2 id="fit-title">See What Fits Inside</h2>
                    <p>Choose your box size to explore what you can store.</p>
                </div>
                <BoxFitGallery />
            </section>
            <section
                className="section dashboard-section"
                aria-labelledby="dashboard-title"
            >
                <div className="dashboard-copy">
                    <p className="eyebrow">Total control</p>
                    <h2 id="dashboard-title">
                        Manage storage without visiting a storage unit.
                    </h2>
                    <div className="workflow-list">
                        <span>Order</span>
                        <span>Pack</span>
                        <span>Drop Off</span>
                        <span>Pick Up</span>
                    </div>
                    <Link className="button button-primary" href="#">
                        Start Storing
                    </Link>
                </div>
                <figure className="app-preview" aria-labelledby="app-available-title">
                    <figcaption className="coming-soon-panel">
                        <p className="eyebrow">Digital tools</p>
                        <h3 id="app-available-title">The Fort Lox App Is Now Available!</h3>
                    </figcaption>
                    <img
                        className="app-store-icon"
                        src="/assets/App%20Store%20Marketing/fort-lox-storage.png"
                        alt="Fort Lox Storage app icon"
                        loading="lazy"
                    />
                    <a
                        className="app-store-badge"
                        href="https://apps.apple.com/us/app/fort-lox-storage/id6834524147"
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Download Fort Lox Storage on the App Store"
                    >
                        <img
                            src="/assets/App%20Store%20Marketing/black.svg"
                            alt="Download on the App Store"
                            loading="lazy"
                        />
                    </a>
                </figure>
            </section>
            <section
                className="section section-white faq-section"
                id="faq"
                aria-labelledby="faq-title"
            >
                <div className="section-heading">
                    <p className="eyebrow">Self-storage FAQs</p>
                    <h2 id="faq-title">Questions? We've got answers.</h2>
                </div>
                <div className="faq-list">
                    <details>
                        <summary>How much does pickup cost?</summary>
                        <p>
                            It's free. Book a 30-minute appointment and pick up or drop off your
   boxes curbside at our Pompano Beach facility.
                        </p>
                    </details>
                   
                    <details>
                        <summary>How do I cancel my subscription?</summary>
                        <p>
                            You can set up a cancellation at any time online or through the app. When requesting a cancellation, you'll schedule two curbside appointments: one to retrieve your items from storage, and another to return the empty boxes.
                        </p>
                    </details>
                    <details>
                        <summary>What if I'm late for my appointment?</summary>
                        <p>
                            You have a 30-minute grace period from your scheduled time. If you
   can't make it within that window, you'll need to book a new appointment.
                        </p>
                    </details>
                   
                </div>

            </section>
        </div>
    );
}
