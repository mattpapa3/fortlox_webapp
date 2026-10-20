import Link from "next/link";
import { BOX_SIZES } from "@/utils/boxSizes";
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
                    <div className="video-stage">
                        <figure className="video-shell">
                            <img
                                className="video-card"
                                src="/assets/Images/guy_delivering_box.jpg"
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
                            src="/assets/Images/Moving Boxes.jpg"
                            alt="Fort Lox moving boxes ready to pack"
                            loading="lazy"
                        />
                        <span className="step-number">01</span>
                        <h3>Order your box delivery and pack</h3>
                        <p>Order online or through our app.</p>
                    </article>
                    <article className="step-card">
                        <img
                            className="step-image"
                            src="/assets/Images/Fort Lox Box Image.jpg"
                            alt="Fort Lox storage service pickup and delivery"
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
                            src="/assets/Images/fort lox storage service image.jpg"
                            alt="Fort Lox box for organized storage"
                            loading="lazy"
                        />
                        <span className="step-number">03</span>
                        <h3>Request pick up</h3>
                        <p>
                            Request a pick up directly through the app for safe and secure storage on demand.
                        </p>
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
                            <img className="box-size-image" src="/assets/New_Box.png" alt={size.label + ' Fort Lox storage box'} loading="lazy" />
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
                            On demand delivery and pick up right at your door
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
                        <span>Organize</span>
                        <span>Ship</span>
                        <span>Retrieve</span>
                    </div>
                    <Link className="button button-primary" href="#">
                        Start Storing
                    </Link>
                </div>
                <figure className="app-preview" aria-labelledby="app-coming-title">
                    <figcaption className="coming-soon-panel">
                        <p className="eyebrow">Digital tools</p>
                        <h3 id="app-coming-title">App coming soon!</h3>
                        <p>
                            Fort Lox is planning an app experience for tracking boxes,
                            requesting pickups, and scheduling returns.
                        </p>
                    </figcaption>
                    <img
                        src="/assets/Images/App Interface.png"
                        alt="Fort Lox app interface preview showing box storage, shipping, and retrieval screens"
                        loading="lazy"
                    />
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
                        <summary>How much does delivery and pickup cost?</summary>
                        <p>
                            Your first delivery is free. After that, each delivery or pickup is $25. Alternatively, for $25 per month, you can upgrade to unlimited free deliveries and pickups.
                        </p>
                    </details>
                    <details>
                        <summary>How do I cancel my subscription?</summary>
                        <p>
                            You can set up a cancellation at any time online or through the app. When requesting a cancellation, you'll schedule two requests: one to retrieve your items from storage, and another to return the empty boxes.
                        </p>
                    </details>
                    <details>
                        <summary>How long does delivery take?</summary>
                        <p>
                            When placing an order, simply select an available date and time window, and we will deliver your items right within that window.
                        </p>
                    </details>
                </div>

            </section>
        </div>
    );
}
