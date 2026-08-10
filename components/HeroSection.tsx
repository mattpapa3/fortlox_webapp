import Link from "next/link";

export default function HeroSection() {
    return (
        <main id="top">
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
                        <p>Order by phone or order through our app ordering made simple.</p>
                    </article>
                    <article className="step-card">
                        <img
                            className="step-image"
                            src="/assets/Images/fort lox storage service image.jpg"
                            alt="Fort Lox storage service pickup and delivery"
                            loading="lazy"
                        />
                        <span className="step-number">02</span>
                        <h3>Activate and organize</h3>
                        <p>
                            Use our app to name each box make simple notes and keep a clean
                            record of what you are storing in each box.
                        </p>
                    </article>
                    <article className="step-card">
                        <img
                            className="step-image"
                            src="/assets/Images/Fort Lox Box image.jpg"
                            alt="Fort Lox box for organized storage"
                            loading="lazy"
                        />
                        <span className="step-number">03</span>
                        <h3>Order your pick up</h3>
                        <p>
                            Order your pick up directly through the app or drop your box off at
                            our facility for safe secure storage on demand.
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
                    <p>Choose the box size that fits your storage needs.</p>
                </div>
                <div className="box-size-grid" aria-label="Fort Lox box size options">
                    <article className="box-size-card">
                        <img
                            className="box-size-image"
                            src="/assets/New_Box.png"
                            alt="28 x 20 x 15 Fort Lox box"
                            loading="lazy"
                        />
                        <div className="box-size-copy">
                            <p className="box-size-label">Standard Lox Box</p>
                            <h3>28 x 20 x 15</h3>
                            <p>Holds up to 60 pounds.</p>
                        </div>
                    </article>
                    {/* <article className="box-size-card box-size-card-large">
                        <img
                            className="box-size-image"
                            src="/assets/Images/36 x 24 x 16 box.png"
                            alt="36 x 24 x 16 Fort Lox box"
                            loading="lazy"
                        />
                        <div className="box-size-copy">
                            <p className="box-size-label">Large Lox Box</p>
                            <h3>36 x 24 x 18</h3>
                            <p>Holds up to 100 pounds.</p>
                        </div>
                    </article> */}
                </div>
                <div className="perk-row" aria-label="Included perks">
                    <div className="perk">
                        <span className="perk-icon" aria-hidden="true" />
                        <span>Free pick up and drop off at our facility</span>
                    </div>
                    <div className="perk">
                        <span className="perk-icon" aria-hidden="true" />
                        <span>Climate controlled storage</span>
                    </div>
                    <div className="perk">
                        <span className="perk-icon" aria-hidden="true" />
                        <span>
                            On demand drop off and retrieval delivered and picked up right at
                            your door for a fee.
                        </span>
                    </div>
                </div>
            </section>
            <section className="section section-white" aria-labelledby="bundle-title">
                <div className="section-heading">
                    <p className="eyebrow">Bundle &amp; Save</p>
                    <h2 id="bundle-title">More boxes. More savings.</h2>
                    <p>
                        Choose a small or large Lox Box plan that matches how much you need to
                        store.
                    </p>
                </div>
                <div className="bundle-plan-groups">
                    <div className="bundle-plan-group" aria-labelledby="small-bundle-title">
                        <div className="bundle-plan-heading">
                            <p className="eyebrow">Boxes</p>
                            <h3 id="small-bundle-title">Box Plans</h3>
                            <p>28 x 20 x 15 boxes that hold up to 60 pounds.</p>
                        </div>
                        <div className="bundle-grid">
                            <article className="bundle-card">
                                <img
                                    className="bundle-image"
                                    src="/assets/New_Box.png"
                                    alt="24 x 20 x 12 Fort Lox box"
                                    loading="lazy"
                                />
                                <div>
                                    <h3>1 Box</h3>
                                    <p className="bundle-sub">
                                        A simple starter option for one focused storage need.
                                    </p>
                                </div>
                                <div className="bundle-price">
                                    <strong>$20</strong>
                                    <span>per month</span>
                                </div>
                                <Link
                                    className="button button-primary"
                                    href="/orders"
                                >
                                    Order Single
                                </Link>
                            </article>
                            <article className="bundle-card">
                                <img
                                    className="bundle-image"
                                    src="/assets/Bin Options/Basic Bins Red.png"
                                    alt="Three Fort Lox storage boxes"
                                    loading="lazy"
                                />
                                <div>
                                    <h3>3 Boxes</h3>
                                    <p className="bundle-sub">
                                        Small closets, seasonal gear, and extra linens.
                                    </p>
                                </div>
                                <div className="bundle-price">
                                    <strong>$54</strong>
                                    <span>per month</span>
                                </div>
                                <Link
                                    className="button button-primary"
                                    href="/orders"
                                >
                                    Order 3-Pack
                                </Link>
                            </article>
                            <article className="bundle-card bundle-card-featured">
                                <span className="badge">Most Popular</span>
                                <img
                                    className="bundle-image"
                                    src="/assets/Bin Options/Most Popular Red.png"
                                    alt="Six Fort Lox storage boxes"
                                    loading="lazy"
                                />
                                <div>
                                    <h3>6 Boxes</h3>
                                    <p className="bundle-sub">
                                        A stronger fit for apartments, families, and refresh projects.
                                    </p>
                                </div>
                                <div className="bundle-price">
                                    <strong>$96</strong>
                                    <span>per month</span>
                                </div>
                                <Link
                                    className="button button-primary"
                                    href="/orders"
                                >
                                    Order 6-Pack
                                </Link>
                            </article>
                            <article className="bundle-card">
                                <span className="badge badge-value">Best Value</span>
                                <img
                                    className="bundle-image"
                                    src="/assets/Bin Options/Best Value Red.png"
                                    alt="Twelve Fort Lox storage boxes"
                                    loading="lazy"
                                />
                                <div>
                                    <h3>12 Boxes</h3>
                                    <p className="bundle-sub">
                                        The roomiest small-box option for home storage cycles.
                                    </p>
                                </div>
                                <div className="bundle-price">
                                    <strong>$180</strong>
                                    <span>per month</span>
                                </div>
                                <Link
                                    className="button button-primary"
                                    href="/orders"
                                >
                                    Order 12-Pack
                                </Link>
                            </article>
                        </div>
                    </div>
                    {/*
                    <div className="bundle-plan-group" aria-labelledby="large-bundle-title">
                        <div className="bundle-plan-heading">
                            <p className="eyebrow">Large Boxes</p>
                            <h3 id="large-bundle-title">Large Box Plans</h3>
                            <p>36 x 24 x 18 boxes that hold up to 100 pounds.</p>
                        </div>
                        <div className="bundle-grid">
                            <article className="bundle-card">
                                <img
                                    className="bundle-image"
                                    src="/assets/Images/36 x 24 x 16 box.png"
                                    alt="24 x 20 x 12 Fort Lox box"
                                    loading="lazy"
                                />
                                <div>
                                    <h3>1 Large Box</h3>
                                    <p className="bundle-sub">
                                        A simple starter option for one focused storage need.
                                    </p>
                                </div>
                                <div className="bundle-price">
                                    <strong>$30</strong>
                                    <span>per month</span>
                                </div>
                                <Link
                                    className="button button-primary"
                                    href="/orders"
                                >
                                    Order Single
                                </Link>
                            </article>
                            <article className="bundle-card">
                                <img
                                    className="bundle-image"
                                    src="/assets/Bin Options/Basic Bins Large.jpeg"
                                    alt="Three Fort Lox storage boxes"
                                    loading="lazy"
                                />
                                <div>
                                    <h3>3 Large Boxes</h3>
                                    <p className="bundle-sub">
                                        Small closets, seasonal gear, and extra linens.
                                    </p>
                                </div>
                                <div className="bundle-price">
                                    <strong>$75</strong>
                                    <span>per month</span>
                                </div>
                                <Link
                                    className="button button-primary"
                                    href="/orders"
                                >
                                    Order 3-Pack
                                </Link>
                            </article>
                            <article className="bundle-card bundle-card-featured">
                                <span className="badge">Most Popular</span>
                                <img
                                    className="bundle-image"
                                    src="/assets/Bin Options/Most Popular Large.jpeg"
                                    alt="Six Fort Lox storage boxes"
                                    loading="lazy"
                                />
                                <div>
                                    <h3>6 Large Boxes</h3>
                                    <p className="bundle-sub">
                                        A stronger fit for apartments, families, and refresh projects.
                                    </p>
                                </div>
                                <div className="bundle-price">
                                    <strong>$150</strong>
                                    <span>per month</span>
                                </div>
                                <Link
                                    className="button button-primary"
                                    href="/orders"
                                >
                                    Order 6-Pack
                                </Link>
                            </article>
                            <article className="bundle-card">
                                <span className="badge badge-value">Best Value</span>
                                <img
                                    className="bundle-image"
                                    src="/assets/Bin Options/Best Value Large.jpeg"
                                    alt="Twelve Fort Lox storage boxes"
                                    loading="lazy"
                                />
                                <div>
                                    <h3>12 Large Boxes</h3>
                                    <p className="bundle-sub">
                                        The roomiest option for whole-home storage cycles.
                                    </p>
                                </div>
                                <div className="bundle-price">
                                    <strong>$275</strong>
                                    <span>per month</span>
                                </div>
                                <Link
                                    className="button button-primary"
                                    href="/orders"
                                >
                                    Order 12-Pack
                                </Link>
                            </article>
                        </div>
                    </div>
                    */}
                </div>
            </section>
            <section
                className="section fit-section"
                id="fits"
                aria-labelledby="fit-title"
            >
                <div className="section-heading">
                    <p className="eyebrow">See what fits</p>
                    <h2 id="fit-title">Even bigger on the inside.</h2>
                </div>
                <div className="fit-gallery-label">
                    <p className="eyebrow">Standard Box</p>
                    <h3>Fits inside the 28 x 20 x 15 Lox Box</h3>
                </div>
                <div
                    className="fit-marquee"
                    aria-label="Items that fit inside Fort Lox boxes"
                >
                    <div className="fit-track">
                        <figure className="fit-item">
                            <img
                                src="/assets/Aeiral boxes with items/Outdoors.jpeg"
                                alt="Outdoor items stored in a Fort Lox box"
                                loading="lazy"
                            />
                            <figcaption>Outdoor Gear</figcaption>
                        </figure>
                        <figure className="fit-item">
                            <img
                                src="/assets/Aeiral boxes with items/sporting goods.jpeg"
                                alt="Sporting goods stored in a Fort Lox box"
                                loading="lazy"
                            />
                            <figcaption>Sporting Goods</figcaption>
                        </figure>
                        <figure className="fit-item">
                            <img
                                src="/assets/Aeiral boxes with items/books.jpeg"
                                alt="Books stored in a Fort Lox box"
                                loading="lazy"
                            />
                            <figcaption>Books</figcaption>
                        </figure>
                        <figure className="fit-item">
                            <img
                                src="/assets/Aeiral boxes with items/halloween.jpeg"
                                alt="Halloween decorations stored in a Fort Lox box"
                                loading="lazy"
                            />
                            <figcaption>Holiday Decor</figcaption>
                        </figure>
                        <figure className="fit-item">
                            <img
                                src="/assets/Aeiral boxes with items/kitchen equip.jpeg"
                                alt="Kitchen equipment stored in a Fort Lox box"
                                loading="lazy"
                            />
                            <figcaption>Kitchen Equipment</figcaption>
                        </figure>
                        <figure className="fit-item">
                            <img
                                src="/assets/Aeiral boxes with items/Seasonal Clothing.jpeg"
                                alt="Seasonal clothing stored in a Fort Lox box"
                                loading="lazy"
                            />
                            <figcaption>Seasonal Clothing</figcaption>
                        </figure>
                        <figure className="fit-item">
                            <img
                                src="/assets/Aeiral boxes with items/Technology.jpeg"
                                alt="Technology items stored in a Fort Lox box"
                                loading="lazy"
                            />
                            <figcaption>Technology</figcaption>
                        </figure>
                        <figure className="fit-item">
                            <img
                                src="/assets/Aeiral boxes with items/tools.jpeg"
                                alt="Tools stored in a Fort Lox box"
                                loading="lazy"
                            />
                            <figcaption>Tools</figcaption>
                        </figure>
                        <figure className="fit-item">
                            <img
                                src="/assets/Aeiral boxes with items/toys .jpeg"
                                alt="Toys stored in a Fort Lox box"
                                loading="lazy"
                            />
                            <figcaption>Toys</figcaption>
                        </figure>
                        <figure className="fit-item" aria-hidden="true">
                            <img
                                src="/assets/Aeiral boxes with items/Outdoors.jpeg"
                                alt=""
                                loading="lazy"
                            />
                            <figcaption>Outdoor Gear</figcaption>
                        </figure>
                        <figure className="fit-item" aria-hidden="true">
                            <img
                                src="/assets/Aeiral boxes with items/sporting goods.jpeg"
                                alt=""
                                loading="lazy"
                            />
                            <figcaption>Sporting Goods</figcaption>
                        </figure>
                        <figure className="fit-item" aria-hidden="true">
                            <img
                                src="/assets/Aeiral boxes with items/books.jpeg"
                                alt=""
                                loading="lazy"
                            />
                            <figcaption>Books</figcaption>
                        </figure>
                        <figure className="fit-item" aria-hidden="true">
                            <img
                                src="/assets/Aeiral boxes with items/halloween.jpeg"
                                alt=""
                                loading="lazy"
                            />
                            <figcaption>Holiday Decor</figcaption>
                        </figure>
                        <figure className="fit-item" aria-hidden="true">
                            <img
                                src="/assets/Aeiral boxes with items/kitchen equip.jpeg"
                                alt=""
                                loading="lazy"
                            />
                            <figcaption>Kitchen Equipment</figcaption>
                        </figure>
                        <figure className="fit-item" aria-hidden="true">
                            <img
                                src="/assets/Aeiral boxes with items/Seasonal Clothing.jpeg"
                                alt=""
                                loading="lazy"
                            />
                            <figcaption>Seasonal Clothing</figcaption>
                        </figure>
                        <figure className="fit-item" aria-hidden="true">
                            <img
                                src="/assets/Aeiral boxes with items/Technology.jpeg"
                                alt=""
                                loading="lazy"
                            />
                            <figcaption>Technology</figcaption>
                        </figure>
                        <figure className="fit-item" aria-hidden="true">
                            <img
                                src="/assets/Aeiral boxes with items/tools.jpeg"
                                alt=""
                                loading="lazy"
                            />
                            <figcaption>Tools</figcaption>
                        </figure>
                        <figure className="fit-item" aria-hidden="true">
                            <img
                                src="/assets/Aeiral boxes with items/toys .jpeg"
                                alt=""
                                loading="lazy"
                            />
                            <figcaption>Toys</figcaption>
                        </figure>
                    </div>
                </div>
                {/* 
                <div className="fit-gallery-label fit-gallery-label-large">
                    <p className="eyebrow">Large Box</p>
                    <h3>Fits inside the 36 x 24 x 18 Lox Box</h3>
                </div>
                <div
                    className="fit-marquee fit-marquee-large"
                    aria-label="Items that fit inside large Fort Lox boxes"
                >
                    <div className="fit-track">
                        <figure className="fit-item">
                            <img
                                src="/assets/Aerial Large Boxes/Computer Accessories.jpeg"
                                alt="Computer accessories stored in a large Fort Lox box"
                                loading="lazy"
                            />
                            <figcaption>Computer Accessories</figcaption>
                        </figure>
                        <figure className="fit-item">
                            <img
                                src="/assets/Aerial Large Boxes/Filming accessories.jpeg"
                                alt="Filming accessories stored in a large Fort Lox box"
                                loading="lazy"
                            />
                            <figcaption>Filming Accessories</figcaption>
                        </figure>
                        <figure className="fit-item">
                            <img
                                src="/assets/Aerial Large Boxes/Golf Clubs.jpeg"
                                alt="Golf clubs stored in a large Fort Lox box"
                                loading="lazy"
                            />
                            <figcaption>Golf Clubs</figcaption>
                        </figure>
                        <figure className="fit-item">
                            <img
                                src="/assets/Aerial Large Boxes/Lawn Chairs.jpeg"
                                alt="Lawn chairs stored in a large Fort Lox box"
                                loading="lazy"
                            />
                            <figcaption>Lawn Chairs</figcaption>
                        </figure>
                        <figure className="fit-item">
                            <img
                                src="/assets/Aerial Large Boxes/Paintings & Frames.jpeg"
                                alt="Paintings and frames stored in a large Fort Lox box"
                                loading="lazy"
                            />
                            <figcaption>Paintings &amp; Frames</figcaption>
                        </figure>
                        <figure className="fit-item">
                            <img
                                src="/assets/Aerial Large Boxes/Rugs & Carpets.jpeg"
                                alt="Rugs and carpets stored in a large Fort Lox box"
                                loading="lazy"
                            />
                            <figcaption>Rugs &amp; Carpets</figcaption>
                        </figure>
                        <figure className="fit-item">
                            <img
                                src="/assets/Aerial Large Boxes/Snow.jpeg"
                                alt="Snow gear stored in a large Fort Lox box"
                                loading="lazy"
                            />
                            <figcaption>Snow Gear</figcaption>
                        </figure>
                        <figure className="fit-item">
                            <img
                                src="/assets/Aerial Large Boxes/Wrapping Papers.jpeg"
                                alt="Wrapping papers stored in a large Fort Lox box"
                                loading="lazy"
                            />
                            <figcaption>Wrapping Papers</figcaption>
                        </figure>
                        <figure className="fit-item" aria-hidden="true">
                            <img
                                src="/assets/Aerial Large Boxes/Computer Accessories.jpeg"
                                alt=""
                                loading="lazy"
                            />
                            <figcaption>Computer Accessories</figcaption>
                        </figure>
                        <figure className="fit-item" aria-hidden="true">
                            <img
                                src="/assets/Aerial Large Boxes/Filming accessories.jpeg"
                                alt=""
                                loading="lazy"
                            />
                            <figcaption>Filming Accessories</figcaption>
                        </figure>
                        <figure className="fit-item" aria-hidden="true">
                            <img
                                src="/assets/Aerial Large Boxes/Golf Clubs.jpeg"
                                alt=""
                                loading="lazy"
                            />
                            <figcaption>Golf Clubs</figcaption>
                        </figure>
                        <figure className="fit-item" aria-hidden="true">
                            <img
                                src="/assets/Aerial Large Boxes/Lawn Chairs.jpeg"
                                alt=""
                                loading="lazy"
                            />
                            <figcaption>Lawn Chairs</figcaption>
                        </figure>
                        <figure className="fit-item" aria-hidden="true">
                            <img
                                src="/assets/Aerial Large Boxes/Paintings & Frames.jpeg"
                                alt=""
                                loading="lazy"
                            />
                            <figcaption>Paintings &amp; Frames</figcaption>
                        </figure>
                        <figure className="fit-item" aria-hidden="true">
                            <img
                                src="/assets/Aerial Large Boxes/Rugs & Carpets.jpeg"
                                alt=""
                                loading="lazy"
                            />
                            <figcaption>Rugs &amp; Carpets</figcaption>
                        </figure>
                        <figure className="fit-item" aria-hidden="true">
                            <img
                                src="/assets/Aerial Large Boxes/Snow.jpeg"
                                alt=""
                                loading="lazy"
                            />
                            <figcaption>Snow Gear</figcaption>
                        </figure>
                        <figure className="fit-item" aria-hidden="true">
                            <img
                                src="/assets/Aerial Large Boxes/Wrapping Papers.jpeg"
                                alt=""
                                loading="lazy"
                            />
                            <figcaption>Wrapping Papers</figcaption>
                        </figure>
                    </div>
                </div>
                */}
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
                        <summary>What is included in the 3-month plan?</summary>
                        <p>Discounted delivery and pick up and free packing supplies.</p>
                    </details>
                    <details>
                        <summary>Are there additional fees?</summary>
                        <p>
                            Additional fees would be for door-to-door delivery or pick up.
                            Shipping charges will apply for any delivery and retrieval outside
                            of a 25 mile radius.
                        </p>
                    </details>
                    <details>
                        <summary>How long does retrieval take?</summary>
                        <p>
                            Retrieval timing depends on location. The intended service model is
                            simple request-based delivery, typically in a short business-day
                            window.
                        </p>
                    </details>
                </div>
            </section>
        </main>
    );
}