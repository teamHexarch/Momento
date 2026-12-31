export default function PrivacyBody() {
  return (
    <>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="top">
        <a className="brand" href="/"><img src="assets/momento-icon.png" alt="" />Momento</a>
        <a className="back" href="/">Back to Momento</a>
      </header>

      <main id="main-content">
        <h1>PRIVACY POLICY</h1>
        <p className="updated">Last updated December 31, 2026</p>
        {/* Final since 31 December 2026: the owner's decision, without a lawyer's review. When this policy changes, change the date
            above and the privacy version in Server/src/config/env.js: people are then asked to agree again. */}

        {/* The words are in English only for now, so the site doesn’t translate odd pieces of them */}
        <div className="policy" data-no-i18n="" lang="en" dir="ltr">
        <p>
          This Privacy Notice for <strong>Studio Hexarch</strong> (“<strong>we</strong>,” “<strong>us</strong>,” or “<strong>our</strong>”) describes how and why we might access, collect, store, use, and/or share (“<strong>process</strong>”) your personal information when you use our services (“<strong>Services</strong>”), including when you:
        </p>

        <ul>
          <li>
            Visit our website at <a target="_blank" rel="noopener noreferrer" href="https://momento.hexarch.org">momento.hexarch.org</a> or any website of ours that links to this Privacy Notice.
          </li>
          <li>
            Use <strong>Momento</strong>, a shared event photo-album platform where hosts and guests can create events, join albums via QR code or invite code, upload and download event photos (including as .zip files), explore events, and participate in interactive event games and photo competitions.
          </li>
          <li>
            Engage with us in other related ways, including support inquiries, safety reviews, or events.
          </li>
        </ul>

        <p>
          <strong>Questions or concerns?</strong> Reading this Privacy Notice will help you understand your privacy rights and choices. We are responsible for making decisions about how your personal information is processed. If you do not agree with our policies and practices, please do not use our Services. If you still have any questions or concerns, please contact us at <a href="mailto:team@hexarch.org">team@hexarch.org</a>.
        </p>

        <h2>SUMMARY OF KEY POINTS</h2>
        <p>
          <strong><em>This summary provides key points from our Privacy Notice, but you can find out more details about any of these topics by clicking the link following each key point or by using our <a href="#toc">table of contents</a> below.</em></strong>
        </p>
        <p>
          <strong>What personal information do we process?</strong> We process personal information depending on how you interact with us and the Services. Learn more about <a href="#personalinfo">personal information you disclose to us</a>.
        </p>
        <p>
          <strong>Do we process any sensitive personal information?</strong> Where necessary with consent or as permitted by law, we may process limited sensitive/moderation-related data. Learn more about <a href="#sensitiveinfo">sensitive information we process</a>.
        </p>
        <p>
          <strong>Do we collect any information from third parties?</strong> We do not collect unsolicited marketing profiles from third parties; authentication and moderation integrations only process data you provide or authorize.
        </p>
        <p>
          <strong>How do we process your information?</strong> To provide, improve, and administer our Services, communicate with you, moderate uploads, protect safety, and comply with law. Learn more about <a href="#infouse">how we process your information</a>.
        </p>
        <p>
          <strong>In what situations and with which parties do we share personal information?</strong> We disclose data to the service providers that run Momento, to the outside services that some features use (such as maps and place search), and in specific legal or safety situations. We do not sell personal information or share it for third-party behavioral advertising. Learn more about <a href="#whoshare">when and with whom we share your personal information</a>.
        </p>
        <p>
          <strong>How do we keep your information safe?</strong> We use organizational and technical safeguards, though no transmission or storage method is 100% secure. Learn more about <a href="#infosafe">how we keep your information safe</a>.
        </p>
        <p>
          <strong>What are your rights?</strong> Depending on your location, you may have rights under applicable privacy laws. Learn more about <a href="#privacyrights">your privacy rights</a>.
        </p>
        <p>
          <strong>How do you exercise your rights?</strong> Visit <a target="_blank" rel="noopener noreferrer" href="https://momento.hexarch.org/support">https://momento.hexarch.org/support</a> or email <a href="mailto:team@hexarch.org">team@hexarch.org</a>.
        </p>

        <h2 id="toc">TABLE OF CONTENTS</h2>
        <ul>
          <li><a href="#infocollect">1. WHAT INFORMATION DO WE COLLECT?</a></li>
          <li><a href="#infouse">2. HOW DO WE PROCESS YOUR INFORMATION?</a></li>
          <li><a href="#legalbases">3. WHAT LEGAL BASES DO WE RELY ON TO PROCESS YOUR PERSONAL INFORMATION?</a></li>
          <li><a href="#whoshare">4. WHEN AND WITH WHOM DO WE SHARE YOUR PERSONAL INFORMATION?</a></li>
          <li><a href="#cookies">5. DO WE USE COOKIES AND OTHER TRACKING TECHNOLOGIES?</a></li>
          <li><a href="#ai">6. DO WE OFFER ARTIFICIAL INTELLIGENCE-BASED PRODUCTS?</a></li>
          <li><a href="#sociallogins">7. HOW DO WE HANDLE YOUR SOCIAL LOGINS?</a></li>
          <li><a href="#intltransfers">8. IS YOUR INFORMATION TRANSFERRED INTERNATIONALLY?</a></li>
          <li><a href="#inforetain">9. HOW LONG DO WE KEEP YOUR INFORMATION?</a></li>
          <li><a href="#infosafe">10. HOW DO WE KEEP YOUR INFORMATION SAFE?</a></li>
          <li><a href="#infominors">11. DO WE COLLECT INFORMATION FROM MINORS?</a></li>
          <li><a href="#privacyrights">12. WHAT ARE YOUR PRIVACY RIGHTS?</a></li>
          <li><a href="#DNT">13. CONTROLS FOR DO-NOT-TRACK FEATURES</a></li>
          <li><a href="#uslaws">14. DO UNITED STATES RESIDENTS HAVE SPECIFIC PRIVACY RIGHTS?</a></li>
          <li><a href="#otherlaws">15. DO OTHER REGIONS HAVE SPECIFIC PRIVACY RIGHTS?</a></li>
          <li><a href="#clausea">16. PHOTO MODERATION, SAFETY EXCEPTIONS &amp; MEDIA SCOPE</a></li>
          <li><a href="#policyupdates">17. DO WE MAKE UPDATES TO THIS NOTICE?</a></li>
          <li><a href="#contact">18. HOW CAN YOU CONTACT US ABOUT THIS NOTICE?</a></li>
          <li><a href="#request">19. HOW CAN YOU REVIEW, UPDATE, OR DELETE THE DATA WE COLLECT FROM YOU?</a></li>
        </ul>

        <h2 id="infocollect">1. WHAT INFORMATION DO WE COLLECT?</h2>
        <h3 id="personalinfo">Personal information you disclose to us</h3>
        <p><strong><em>In Short:</em></strong> <em>We collect personal information that you provide to us.</em></p>
        <p>
          We collect personal information that you voluntarily provide to us when you register on the Services, participate in events or competitions, or contact us. Personal information we may collect includes:
        </p>
        <ul>
          <li>Email addresses</li>
          <li>Passwords (stored using cryptographic hashing where applicable)</li>
          <li>Contact preferences</li>
          <li>The result of the age check at sign-up: whether you are under 18, when it was checked and, if you are 16 or 17, when you confirmed that a parent or guardian agrees (we ask for your date of birth but do not keep it)</li>
          <li>Contact or authentication data</li>
          <li>Names</li>
          <li>Usernames</li>
          <li>Photos and images (album, cover, profile, and competition photos)</li>
          <li>Event details (such as event dates and venues)</li>
          <li>Photo reports and moderation review requests</li>
        </ul>

        <h3 id="sensitiveinfo">Sensitive Information</h3>
        <p>
          When necessary, with your consent or as otherwise permitted by applicable law, we may process account authentication data and safety/moderation records (including file fingerprints of staff-refused under-18 uploads where applicable).
        </p>

        <p>
          <strong>Social Media Login Data.</strong> If you choose to register or sign in with your Google account, we receive only the profile/authentication information you authorize through Google Sign-In, as described in <a href="#sociallogins">Section 7</a>.
        </p>

        <h3 id="infocollect-auto">Information automatically collected</h3>
        <p><strong><em>In Short:</em></strong> <em>Technical log, device, and approximate location data are collected automatically to operate and secure the Services.</em></p>
        <p>
          We automatically collect certain technical information when you visit or use the Services, including:
        </p>
        <ul>
          <li><em>Log and Usage Data:</em> IP address, timestamps, pages/files viewed, error reports, and feature interactions.</li>
          <li><em>Device Data:</em> Browser type, operating system, device/app identifiers, and configuration settings.</li>
          <li><em>Location Data:</em> Coarse/IP-based location, or device location if you explicitly grant permission.</li>
        </ul>

        <h3>Google API</h3>
        <p>
          Our use of information received from Google APIs adheres to the <a href="https://developers.google.com/terms/api-services-user-data-policy" rel="noopener noreferrer" target="_blank">Google API Services User Data Policy</a>, including the <a href="https://developers.google.com/terms/api-services-user-data-policy#limited-use" rel="noopener noreferrer" target="_blank">Limited Use requirements</a>.
        </p>

        <h2 id="infouse">2. HOW DO WE PROCESS YOUR INFORMATION?</h2>
        <p><strong><em>In Short:</em></strong> <em>We process your information to deliver, secure, moderate, and administer the Services, and to comply with applicable law.</em></p>
        <ul>
          <li><strong>Account creation and authentication:</strong> Create, sign in to, and maintain user accounts.</li>
          <li><strong>Service delivery:</strong> Host albums, enable QR/invite joins, serve photos and .zip downloads, and run event games/competitions.</li>
          <li><strong>Support and inquiries:</strong> Respond to support requests, DSARs, and appeals.</li>
          <li><strong>Administrative communications:</strong> Send essential policy, security, or account notices.</li>
          <li><strong>User-to-user features:</strong> Support host/guest event sharing within albums.</li>
          <li><strong>Security and fraud prevention:</strong> Protect infrastructure, prevent abuse, and detect unauthorized access.</li>
          <li><strong>Vital interests:</strong> Protect individuals where necessary to prevent harm.</li>
          <li>
            <strong>Screen and moderate uploaded content:</strong> Process uploaded images (album, cover, profile, imported Google profile, and competition photos) using automated safety screening and age-range estimation on selected uploads to enforce safety rules and route flagged album photos for review. <em>Retention:</em> Refused covers, profile photos, and competition entries are not retained; unconfirmed album photos awaiting automated-check retries stay private for approximately 3 hours before refusal; approved images remain until deleted by the user or host (unless held as reported content or for legal preservation).
          </li>
          <li>
            <strong>Retain moderation records, photo reports, and refused-file fingerprints:</strong> Process reports, moderation logs, and file fingerprints of staff-refused photos involving someone who may be under 18 to investigate abuse and prevent re-approval. <em>Retention:</em> Staff-refused under-18 records and fingerprints are kept for up to 1 year or until account deletion where applicable; reported photos and related reports may be retained as needed for safety, abuse prevention, or legal holds.
          </li>
        </ul>

        <h2 id="legalbases">3. WHAT LEGAL BASES DO WE RELY ON TO PROCESS YOUR PERSONAL INFORMATION?</h2>
        <p><em><strong>In Short:</strong> We process personal information only where we have a valid legal basis under applicable law.</em></p>
        <p><strong><u>If you are located in the EU or UK:</u></strong></p>
        <ul>
          <li><strong>Consent:</strong> Where you give permission for a specific processing activity (which you may withdraw).</li>
          <li><strong>Performance of a Contract:</strong> To provide the Momento Services you request.</li>
          <li>
            <strong>Legitimate Interests:</strong> To maintain service reliability, diagnose faults, prevent fraud, moderate uploaded content (including screening for prohibited imagery and age-range estimation on selected uploads), investigate reports, and prevent re-approval of previously refused files.
          </li>
          <li><strong>Legal Obligations:</strong> To comply with applicable laws, court orders, or lawful preservation requests.</li>
          <li><strong>Vital Interests:</strong> To protect a person’s safety where needed.</li>
        </ul>

        <p><strong><u>If you are located in Canada:</u></strong></p>
        <p>
          We process personal information with express or implied consent where applicable, and under statutory exceptions permitted by PIPEDA or Quebec Law 25 (such as fraud/abuse investigations, legal compliance, or vital safety interests).
        </p>

        <h2 id="whoshare">4. WHEN AND WITH WHOM DO WE SHARE YOUR PERSONAL INFORMATION?</h2>
        <p><strong><em>In Short:</em></strong> <em>We disclose personal information to the service providers that run Momento, to the outside services that some features use, and in limited legal or safety circumstances—never for third-party behavioral advertising or data sales.</em></p>
        <ul>
          <li><strong>AI Service Providers:</strong> Amazon Rekognition</li>
          <li><strong>Third-Party Account Connection:</strong> Google account</li>
          <li><strong>Cloud Computing Services:</strong> Amazon Web Services (AWS)</li>
          <li><strong>Data Backup and Security:</strong> MongoDB Atlas, Google reCAPTCHA</li>
          <li><strong>Functionality and Infrastructure Optimization:</strong> Amazon CloudFront</li>
          <li><strong>User Account Registration and Authentication:</strong> Google Sign-In</li>
          <li><strong>Website Hosting:</strong> Amazon Lightsail</li>
          <li><strong>Transactional Email Delivery:</strong> Amazon Simple Email Service (SES)</li>
          <li><strong>Email Support &amp; Privacy Inquiries:</strong> Google Workspace (Gmail)</li>
          <li><strong>Cloud Database Hosting:</strong> MongoDB Atlas</li>
        </ul>
        <p>
          Some features also use these outside services, which receive only what is described here:
        </p>
        <ul>
          <li><strong>Map Images (Social page):</strong> Esri, which receives your IP address and the part of the map you look at</li>
          <li><strong>Map Software (Social page):</strong> unpkg, which receives your IP address</li>
          <li><strong>Approximate Location:</strong> GeoJS, only if you tap “Use my approximate area”; it receives your IP address and returns a rough town</li>
          <li><strong>Place Search:</strong> Photon (komoot), which receives the place name you type, your IP address when your browser contacts it directly and, only if you have already allowed location, your position rounded to about 10 km</li>
          <li><strong>Notifications:</strong> your browser’s notification service (such as Google, Mozilla, or Apple), only if you turn on notifications</li>
        </ul>
        <p>
          We may also disclose information in connection with a corporate reorganization/transfer (subject to confidentiality obligations), to other event participants within shared albums you choose to use, or to comply with valid legal/law-enforcement obligations.
        </p>

        <h2 id="cookies">5. DO WE USE COOKIES AND OTHER TRACKING TECHNOLOGIES?</h2>
        <p><strong><em>In Short:</em></strong> <em>We use essential cookies and similar storage mechanisms for authentication, security, and core site operation.</em></p>
        <p>
          We do not use third-party advertising networks or cross-context behavioral advertising pixels. You can manage browser cookie settings in your browser, though disabling essential cookies may affect sign-in and album functionality.
        </p>

        <h2 id="ai">6. DO WE OFFER ARTIFICIAL INTELLIGENCE-BASED PRODUCTS?</h2>
        <p><strong><em>In Short:</em></strong> <em>We use automated image analysis for trust, safety, and moderation, and to help hosts shortlist photo competitions.</em></p>
        <p>
          Every uploaded photo is processed through <strong>Amazon Web Services (AWS) AI</strong> (including Amazon Rekognition) for <strong>image analysis</strong> (safety screening on every photo, and an age-range estimation on photos that screening flags), not for consumer profiling or ad targeting. When a host asks for a shortlist in a photo competition, Rekognition also looks at the entries (what is in the picture, smiles, open eyes, and sharpness) to suggest finalists. The host chooses the winners, and we do not use image analysis to identify anyone.
        </p>

        <h3 id="automated">Decisions made by computer</h3>
        <p>Some decisions on Momento are made by a computer program, without a person:</p>
        <ul>
          <li><strong>Your photos:</strong> whether a photo you upload is shown, kept private, or refused. This uses the photo itself, how much nudity the check finds, and an estimate of the age range of people in it if the check flags it. A file we have already removed is refused when it is uploaded again, using its file fingerprint.</li>
          <li><strong>Reported photos:</strong> a photo is hidden from everyone, until our staff decide, once three people in the album have reported it. This uses the reports, when those people joined, and whether they have added photos.</li>
          <li><strong>Signing up:</strong> whether you are old enough for an account. This uses your date of birth, which we do not keep.</li>
          <li><strong>Joining an event:</strong> if the host asks for guests to be at the venue, whether you are let in straight away or the host is asked first. This uses your device location, if you allow it.</li>
          <li><strong>Security:</strong> whether a sign-up or login is stopped for a while. This uses your email address, IP address, failed tries, and the result of Google reCAPTCHA.</li>
        </ul>
        <p>For other decisions, a computer program helps a person decide:</p>
        <ul>
          <li><strong>Photo reviews:</strong> our staff see what the automatic check found when they review a photo.</li>
          <li><strong>Photo competitions:</strong> the host sees suggested finalists, then chooses the winners.</li>
          <li><strong>Copyright:</strong> our staff decide each complaint. An account is suspended automatically after three photos have been removed for copyright.</li>
        </ul>
        <p>
          If you think one of these decisions is wrong, use Request review where Momento offers it, or email <a href="mailto:team@hexarch.org">team@hexarch.org</a> and a person will read it. A photo cannot be reviewed when we did not keep it, or when the check found nudity and is very sure.
        </p>

        <h2 id="sociallogins">7. HOW DO WE HANDLE YOUR SOCIAL LOGINS?</h2>
        <p><strong><em>In Short:</em></strong> <em>Momento supports Google Sign-In; we do not request social-network friends lists.</em></p>
        <p>
          If you register or sign in using your Google account, we receive only the basic account details you authorize (such as your email address, name, and profile image if imported) solely to authenticate and manage your Momento account.
        </p>

        <h2 id="intltransfers">8. IS YOUR INFORMATION TRANSFERRED INTERNATIONALLY?</h2>
        <p><strong><em>In Short:</em></strong> <em>Data may be processed in Australia, the United States, and other processor locations.</em></p>
        <p>
          Our primary infrastructure and processor footprint spans <strong>Australia</strong> and the <strong>United States</strong> (and other regions where our contracted sub-processors operate, see <a href="#whoshare">Section 4</a>). For EEA, UK, and Swiss transfers where applicable, we rely on appropriate safeguards including the European Commission’s Standard Contractual Clauses (and applicable UK/Swiss addenda or processor DPAs), details of which can be requested via <a href="mailto:team@hexarch.org">team@hexarch.org</a>.
        </p>

        <h2 id="inforetain">9. HOW LONG DO WE KEEP YOUR INFORMATION?</h2>
        <p><strong><em>In Short:</em></strong> <em>Baseline retention matches account lifetime, subject to narrow cleanup, safety, and legal exceptions.</em></p>
        <p>
          We retain personal information only as long as necessary for the purposes described in this notice (generally for the lifetime of your account), subject to the carve-outs in <a href="#infominors">Section 11</a> and <a href="#clausea">Section 16</a>. Backups of our database are kept apart from the live Service and are deleted on a schedule: daily backups within about 7 weeks, and monthly backups within 15 months. They do not include the photo files.
        </p>

        <h2 id="infosafe">10. HOW DO WE KEEP YOUR INFORMATION SAFE?</h2>
        <p><strong><em>In Short:</em></strong> <em>We maintain technical and organizational safeguards proportional to risk.</em></p>
        <p>
          We use TLS encryption in transit, access controls, and cloud security features across our infrastructure. However, no internet transmission or storage system can be guaranteed 100% secure.
        </p>
        <p>
          If a data breach is likely to cause you serious harm, we will tell you and the Office of the Australian Information Commissioner as soon as we can, and tell you what you can do to protect yourself.
        </p>

        <h2 id="infominors">11. DO WE COLLECT INFORMATION FROM MINORS?</h2>
        <p><strong><em>In Short:</em></strong> <em>Momento is not directed at children under 16, and we use targeted moderation safeguards for shared event photos.</em></p>
        <p>
          Momento is not directed at children under the age of 16, and account eligibility is governed by our Terms of Service. You must be at least 16 years old to create an account: sign-up asks for your date of birth and refuses anyone under 16, and if you are 16 or 17 you must confirm that a parent or guardian agrees. Because guests upload shared event photos that may incidentally include people who appear to be under 18, we use automated content screening together with automated age estimation (powered by third-party cloud moderation services) on images that cross certain suggestive-content thresholds—not on every uploaded photo—to help prevent inappropriate imagery involving minors.
        </p>
        <p>
          Specifically, for covers, profile photos (including photos imported from Google accounts), and competition entries, images are automatically refused if suggestive content is detected or if lower-threshold suggestive content involves someone who may be under 18; those refused files are not retained and cannot be appealed for staff review. For album photos, explicit content is locked automatically, and higher-threshold suggestive content where someone may be under 18 (or where an age check cannot be completed on a refused photo) cannot be approved or viewed by staff; however, staff may preserve and escalate a photo for law enforcement without viewing it where required. Lower-threshold suggestive album photos (such as swimwear, bare chests, kissing, or revealing clothing) that may depict someone under 18 are held for human staff review before being published.
        </p>
        <p>
          If an automated age check errors, times out, or returns an incomplete result on a photo requiring review, the photo remains private while retries run (for approximately three hours) and is refused if age cannot be confirmed; covers, profile photos, and competition entries affected by an unavailable check are turned away and must be tried again later. When staff refuse a photo because someone may be under 18, we retain a record and file fingerprint of that exact file for up to one year—or until the uploader deletes their account where applicable—to prevent the same file from being re-approved. Reported photos and related reports are retained even if the photo, album, or account is deleted, and copies may be preserved when held for legal or law-enforcement reasons.
        </p>

        <h2 id="privacyrights">12. WHAT ARE YOUR PRIVACY RIGHTS?</h2>
        <p><strong><em>In Short:</em></strong> <em>Depending on your location, you may have rights to access, correct, delete, restrict, or complain about how we process your personal information.</em></p>
        <p>
          You can review, update, or delete your account settings directly in Momento where supported, or submit a request via <a target="_blank" rel="noopener noreferrer" href="https://momento.hexarch.org/support">https://momento.hexarch.org/support</a> or <a href="mailto:team@hexarch.org">team@hexarch.org</a>.
        </p>
        <p>
          <strong>UK Complaints:</strong> Contact us at <a href="mailto:team@hexarch.org">team@hexarch.org</a> or <a target="_blank" rel="noopener noreferrer" href="https://momento.hexarch.org/support">https://momento.hexarch.org/support</a>. We aim to acknowledge complaints within 30 days. You also have the right to complain to the UK Information Commissioner’s Office (<a target="_blank" rel="noopener noreferrer" href="https://ico.org.uk/make-a-complaint">ico.org.uk/make-a-complaint</a>, 0303 123 1113, Wycliffe House, Water Lane, Wilmslow, Cheshire, SK9 5AF), your <a target="_blank" rel="noopener noreferrer" href="https://ec.europa.eu/justice/data-protection/bodies/authorities/index_en.htm">EU/EEA supervisory authority</a>, or the Swiss <a target="_blank" rel="noopener noreferrer" href="https://www.edoeb.admin.ch/edoeb/en/home.html">FDPIC</a>.
        </p>
        <p>
          <strong>Withdrawing Consent:</strong> Where processing relies on consent, you may withdraw it at any time via <a href="mailto:team@hexarch.org">team@hexarch.org</a> without affecting prior lawful processing.
        </p>

        <h2 id="DNT">13. CONTROLS FOR DO-NOT-TRACK FEATURES</h2>
        <p>
          No uniform technical standard for Do-Not-Track (DNT) signals is finalized, so we do not currently respond to DNT browser signals. Global Privacy Control (GPC) is not actively enabled on the site; because we do not sell data or share it for cross-context behavioral advertising, our disclosures reflect a service-provider-only posture.
        </p>

        <h2 id="uslaws">14. DO UNITED STATES RESIDENTS HAVE SPECIFIC PRIVACY RIGHTS?</h2>
        <p>
          Residents of covered US states (including California under CCPA/CPRA, Colorado, Connecticut, Delaware, Florida, Indiana, Iowa, Kentucky, Louisiana, Maryland, Minnesota, Montana, Nebraska, New Hampshire, New Jersey, Oklahoma, Oregon, Rhode Island, Tennessee, Texas, Utah, and Virginia) may have statutory rights to know, access, correct, delete, port, or appeal decisions regarding personal information.
        </p>

        <table className="cats">
          <thead>
            <tr>
              <th>Category</th>
              <th>Examples</th>
              <th>Collected</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>A. Identifiers</td>
              <td>Name, username, email, IP address, online/account identifiers</td>
              <td>YES</td>
            </tr>
            <tr>
              <td>B. California Customer Records</td>
              <td>Account contact details provided by users</td>
              <td>YES</td>
            </tr>
            <tr>
              <td>C. Protected classifications</td>
              <td>Age-range indicators where relevant to safety screening</td>
              <td>YES</td>
            </tr>
            <tr>
              <td>D. Commercial information</td>
              <td>Purchase history or payment cards</td>
              <td>NO</td>
            </tr>
            <tr>
              <td>E. Biometric / safety-screening records</td>
              <td>Refused-upload file fingerprints / moderation screening artifacts where applicable</td>
              <td>YES</td>
            </tr>
            <tr>
              <td>F. Internet / network activity</td>
              <td>Logs, diagnostics, feature interactions</td>
              <td>YES</td>
            </tr>
            <tr>
              <td>G. Geolocation data</td>
              <td>Coarse/IP location or permitted device location</td>
              <td>YES</td>
            </tr>
            <tr>
              <td>H. Sensory / visual media</td>
              <td>User-uploaded photos and event media (no audio/call recordings or surveillance)</td>
              <td>YES</td>
            </tr>
            <tr>
              <td>I. Professional / employment</td>
              <td>Business/employment records</td>
              <td>NO</td>
            </tr>
            <tr>
              <td>J. Education information</td>
              <td>Student records</td>
              <td>NO</td>
            </tr>
            <tr>
              <td>K. Inferences</td>
              <td>Consumer profiling or behavioral inference summaries</td>
              <td>NO</td>
            </tr>
            <tr>
              <td>L. Sensitive personal information</td>
              <td>Account authentication data and safety/moderation records</td>
              <td>YES</td>
            </tr>
          </tbody>
        </table>

        <p>
          <strong>Retention by Category:</strong> Categories A, B, C, F, G, H, and L generally follow account lifetime (subject to ~3-hour unconfirmed upload cleanup, reports, and legal holds); Category E / safety-refusal fingerprints are retained for up to 1 year or until account deletion where applicable.
        </p>
        <p>
          <strong>No Sale or Behavioral Ad Sharing:</strong> We have not sold personal information or shared it for cross-context behavioral advertising in the preceding 12 months. Service providers that process personal information for us do so under their written data-processing terms; the outside services listed in <a href="#whoshare">Section 4</a> handle what they receive under their own terms.
        </p>
        <p>
          <strong>Exercising Rights &amp; Appeals:</strong> Submit requests at <a target="_blank" rel="noopener noreferrer" href="https://momento.hexarch.org/support">https://momento.hexarch.org/support</a> or email <a href="mailto:team@hexarch.org">team@hexarch.org</a>. Identity verification may be required (including signed authorization for agents). Appeals can be sent to <a href="mailto:team@hexarch.org">team@hexarch.org</a>.
        </p>

        <h2 id="otherlaws">15. DO OTHER REGIONS HAVE SPECIFIC PRIVACY RIGHTS?</h2>
        <h3>Australia</h3>
        <p>
          We handle personal information in accordance with Australia’s <em>Privacy Act 1988</em> (Cth) and the Australian Privacy Principles (APPs), including APP 1 transparency expectations and cross-border disclosure obligations. You may request access to or correction of your personal information via <a target="_blank" rel="noopener noreferrer" href="https://momento.hexarch.org/support">https://momento.hexarch.org/support</a> or <a href="mailto:team@hexarch.org">team@hexarch.org</a>. Unresolved complaints may be lodged with the <a target="_blank" rel="noopener noreferrer" href="https://www.oaic.gov.au/privacy/privacy-complaints/lodge-a-privacy-complaint-with-us">Office of the Australian Information Commissioner (OAIC)</a>.
        </p>

        <h2 id="clausea">16. PHOTO MODERATION, SAFETY EXCEPTIONS &amp; MEDIA SCOPE</h2>
        <p>
          Any sensory or media references in this policy apply solely to user-uploaded photos and event media on Momento (momento.hexarch.org) and do not include audio recording, thermal imaging, or continuous surveillance. Uploaded images may undergo automated safety screening (including Amazon Rekognition) and human review to detect policy violations, and these checks are used strictly for trust, safety, and moderation rather than consumer profiling, data sales, or third-party behavioral advertising. Most data retention follows your account lifetime, except that unconfirmed uploads are scheduled for cleanup after approximately three hours, reported content and safety records may be retained as needed, records or fingerprints relating to staff-refused under-18 access attempts are kept for up to one year or until account deletion where applicable, and preservation may occur where required by law enforcement or legal holds. Privacy inquiries or requests relating to these exceptions can be sent to <a href="mailto:team@hexarch.org">team@hexarch.org</a> or via <a target="_blank" rel="noopener noreferrer" href="https://momento.hexarch.org/support">https://momento.hexarch.org/support</a>.
        </p>

        <h2 id="policyupdates">17. DO WE MAKE UPDATES TO THIS NOTICE?</h2>
        <p>
          We may update this Privacy Notice periodically and revise the “Last updated” date above. Material changes will be communicated via prominent notice on the Services or direct notification where appropriate.
        </p>

        <h2 id="contact">18. HOW CAN YOU CONTACT US ABOUT THIS NOTICE?</h2>
        <p>
          Email <a href="mailto:team@hexarch.org">team@hexarch.org</a>, visit <a target="_blank" rel="noopener noreferrer" href="https://momento.hexarch.org/support">https://momento.hexarch.org/support</a>, or write to:
        </p>
        <p>
          Studio Hexarch<br />
          Melbourne, Victoria, Australia
        </p>

        <h2 id="request">19. HOW CAN YOU REVIEW, UPDATE, OR DELETE THE DATA WE COLLECT FROM YOU?</h2>
        <p>
          Depending on applicable law, you may request access, correction, or deletion of your personal information by visiting <a target="_blank" rel="noopener noreferrer" href="https://momento.hexarch.org/support">https://momento.hexarch.org/support</a> or emailing <a href="mailto:team@hexarch.org">team@hexarch.org</a>.
        </p>

        <p>
          This Privacy Policy was adapted from output generated using Termly’s <a href="https://termly.io/products/privacy-policy-generator/" target="_blank" rel="noopener noreferrer">Privacy Policy Generator</a>.
        </p>
        </div>
      </main>

      <footer>© 2026 Studio Hexarch · <a href="/">Momento</a> · <a href="terms">Terms</a> · <a href="licences">Licences</a> · <a href="albums">My albums</a> · <a href="events">Events near you</a> · <a href="support">Support</a></footer>
    </>
  );
}
