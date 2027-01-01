# Website management guide (for administrators)

Sign in at **/login** with your e-mail. You receive a 6-digit code by e-mail; enter it to
open the **Admin Panel**. The left menu has a **Website management** section.

## How publishing works

Every page and item has two versions:

- **Published** – what visitors see.
- **Draft** – your unsaved/unpublished changes. Visitors never see drafts.

| Button | What it does |
|---|---|
| **Save draft** | Stores your changes privately. Nothing changes on the website. |
| **Preview** | Saves the draft and opens the real website with your drafts applied. Switch between **Desktop / Tablet / Mobile**. A yellow bar shows you are in preview. |
| **Publish** | Asks for confirmation, checks required fields, then makes the changes live immediately. |
| **Unpublish** | Removes the page/item from the website but keeps it as a draft. |
| **Discard draft** | Throws away unpublished changes and returns to the live version. |
| **History** | Lists every published/unpublished/archived/deleted version. **Restore** copies an old version into your draft; publish it to make it live again. |

If something cannot be saved or published, a red message explains why (for example a
missing required field marked with `*`). A green message appears only when the change
really succeeded.

Tip: the browser warns you if you try to leave a page with unsaved changes.

## Modules

**Homepage** – hero heading, highlighted words, subtitle, description, banner image (leave
empty for the built-in illustration), two buttons, trust indicators, statistics, class
cards, featured subjects/courses, "why choose us", "how learning works", learning features,
teaching methodology, enrollment call to action. At the bottom, **Homepage sections** lets
you reorder sections with the arrows, switch them on/off and choose a background colour.
*Statistics are hidden until you add real numbers – please add only verifiable figures.*

**Trust indicators** – the strip of short facts under the homepage banner. Up to 8, each with an icon, a text, an optional
small line and an optional link. Use the arrows to reorder, or switch the whole strip off. Only add facts you can prove.
They belong to the Homepage, so publishing them also publishes other unpublished Homepage changes.

**Navigation** – menu items, their order, destination, on/off, "show on mobile", and
optional dropdown links; plus the Sign in and Student Registration buttons.

**Courses** – add, edit, archive or delete courses. Set class levels, subjects, fee (0 shows
"Contact us for fees"), optional offer fee, duration, highlights, image, display order and
"Feature on homepage". New courses stay hidden until published. Courses that already have
batches, students or payments can only be archived, not deleted.

**Subjects** – name, description, icon and colour (or your own image), classes, order,
"show on homepage". Unpublish a subject to hide it from the website. Link subjects to
courses from the course editor.

**Pricing & discounts** – plans with fee, billing period, classes or course, validity,
included features, button and "highlight this plan". Discounts (percentage or amount) show
only between their start and end dates. Add real offers only.

**About Us** – introduction, image, mission, vision, philosophy, methodology, foundation
information, and whether to show team members and achievements.

**Contact page** – e-mail, phone, WhatsApp, address, Google Maps link, office timings,
social links and contact-form settings. These details also feed the footer.

**Testimonials** – only items marked **Approved** are shown. Add a photo only when consent
was received (the system enforces this).

**Achievements** – real student achievements; images only with consent.

**FAQs**, **Team & faculty**, **Footer** (description, link columns, legal links, copyright
– `{year}` becomes the current year), **SEO & sharing** (default title/description,
keywords, sharing image, per-page title/description/canonical), **Logo & site name**.

**Media library** – all uploaded images. PNG, JPG and WebP originals up to 25 MB are made smaller
automatically: at most 1920 pixels on the long side, saved as WebP. GIF and AVIF files are kept as they are (5 MB at most).
Any image field also has "Choose from library".

**Website enquiries** – contact form messages. Mark them in progress, resolved or spam and
keep internal notes.

## Academic modules (short)

- **Students** – search, edit details, deactivate, and **Enrollments** (course + batch).
- **Teachers** – add teachers, make an existing user a teacher, change roles, deactivate.
- **Batches & timetable** – create batches, assign the teacher, set weekly classes with the online class link.
- **Attendance** – choose batch and date, mark Present/Late/Absent, save.
- **Assignments & results** – create assignments (optionally with a file), grade submissions, enter exam marks, share study materials.
- **Fees** – add fee records, record payments (amount, date, method, reference), waive.
- **Notifications** – announcements for everyone, all students, all teachers or one batch.

Teachers see the same tools in their portal, limited to their own batches. Students see
their own information only.

## Dashboard home

The admin Overview lists what **needs your attention** (new enquiries, students without a batch or class, subscriptions ending this
week, unfinished payments, overdue fees); each line opens the right page. In the menu, **Website management** is folded: click it to open.
On phones, students have a bar at the bottom for Home, Live, Videos, Notes and Tests.

## Notes and materials

Students open **Notes & materials**, choose a subject, then a folder (at first Textbook, Class Notes, Study Material, Previous Exam
Papers, Model Papers), and see a numbered list with **View** and **Download**. The subjects shown are those of the student's class in
Admin > Subjects, with the picture uploaded there, plus "Other Resources" for files without a subject.

To add files: Admin (or Teacher) > Notes & materials > **Add a file**. Pick the batch, subject and folder. **Share and add another** keeps
those choices, which is quickest for a whole book. Lists follow the chapter number; exam papers show the newest year first. The pencil
moves a file to another subject or folder. Admins change the folders themselves with **Folders**: add, rename, reorder, or remove an
empty one. Every subject has the same folders, and renaming one keeps its files. A file belongs to one batch, so share it again for a second batch.

## Receipts by e-mail

After a successful payment the student gets a receipt by e-mail: number, course, plan, dates, amount and payment ID, with a link to
the printable invoice. Admin > Subscriptions & payments > **Payment setup** shows whether e-mail works and can send you a sample.
The business name, address and GSTIN on it come from **Settings** on the same page.

## One device per student

A student account works on one device at a time. Signing in on a second phone or computer signs the first one out: lessons stop
opening there at once, and the page returns to the sign-in screen within a minute. Two browsers, or a private window, count as two
devices; two tabs of one browser do not. Switch it off in Admin > Subscriptions & payments > **Settings**.

An e-mail address that already has an account cannot register again. The form says so and points to Sign in.

## Profile menu and photos

The round picture at the top right of every dashboard opens a menu: **My profile**, **Add / Change photo**, **Remove photo**
and **Log out**. Photos are cropped to a square, made small and kept private: only the person and the administrators can open them.

## Homepage hero / video

Admin > Website management > **Homepage hero / video**. Each entry is one banner.

1. **Add banner** (or **Edit**). The preview on the right changes as you type; switch it between desktop, tablet and mobile.
2. Choose the background: video, image, 3D animated book, 3D school kids (Classes 6 to 10, moving) or gradient. The 3D
   book and the kids are built in, so they need no upload. The 3D book can also sit on top of an image or gradient.
3. **Heading** is white and the **Highlighted words** follow it in gold.
4. Upload a wide video for desktop and an upright one for phones. Always add fallback images: visitors see them while the
   video loads, if it cannot play, and if they have asked their device for less motion.
5. **Save draft** keeps your work private. **Publish** updates the website at once, with no deployment. If publishing fails, the
   old banner stays.
6. Drag banners by the handle to reorder them, or focus the handle and use the arrow keys. With two or more live banners they
   rotate; set the timing under Homepage > Hero slideshow.

Good files: desktop 1920 x 1080 and under 5 MB; mobile 720 x 960 or taller and under 2 MB; 8 to 15 seconds; no sound.

## Selling a course online

Admin > Pricing & discounts > plan > choose the **Course**, set the fee and billing period, switch on **Sell online**, publish.
Watch payments, give or extend access and change the grace period under **Subscriptions & payments**.

## One course for several classes

A course such as "CBSE" can cover Classes 6 to 10. Each student gets only their own class:

- **Plans:** choose the class on each plan (Admin > Pricing & discounts). In Subscriptions, students are offered only the plans of
  their class, and the payment step refuses any other plan.
- **Recordings and live classes:** choose the **Class** when adding one. "All classes in this course" shows it to everyone.
  Older items without a class stay visible to everyone until you edit them.
- A student you put in a batch sees everything made for that batch's class, even if their profile says another class.
- **Notes, assignments and doubts** follow the batch, so make one batch for each class and set its Class.
- The student's class is set in Admin > **Students**. Students cannot change it themselves.

## Notifications

Post one in **Admin > Notifications**. It pops up straight away for the people you chose who have
their dashboard open. Everyone else sees it the next time they open it, and it stays under the bell
until it is read. Hiding or deleting the post removes it from every bell.

The site also sends these by itself:

| When | Who is told |
|---|---|
| A student asks a doubt, or adds a comment to it | Admins and the batch's teacher |
| A doubt is answered | The student who asked |
| A test, question paper, assignment, recording, note or live class is published, or a class time changes | Students of that batch |
| A result is added or an assignment is marked | That student |
| A student registers, a payment arrives, or the contact form is used | Admins |

Popups need the dashboard to be open in the browser. They are not phone push messages, SMS or WhatsApp.

## Question papers and tests

In **Tests > Create test**, choose **Upload question paper** (PDF, Word or photo, up to 20 MB). Keep the
test as a draft until it should begin: once published, students can open the paper straight away.

For an online test, open **Questions**. **Paste a whole paper** reads numbered questions with lettered
options from text you copy out of Word or a PDF. Check the list it shows, then add them together.

## Movement on the website

Sections and cards appear as visitors scroll. It is switched off automatically for anyone whose phone
or computer is set to show less motion.

## Menu dropdowns

Each menu item opens a dropdown that fills itself: Courses lists your published courses, Subjects your published subjects,
Home the sections on the homepage.

To change them, open Admin > Website management > **Menu & dropdowns** and open a menu item:

- **Label** is the name visitors see. **Destination** is a list of every page, section, course and subject on your website.
  Choose **Another web address** at the bottom of the list to link to a different website.
- **Dropdown links** shows what the dropdown has now. Press **Edit these links** to rename, remove, reorder or add links.
  From then on the dropdown keeps your links and new courses are not added by themselves; **Use the automatic list again** undoes that.
- To have no dropdown, switch **Automatic dropdown** off.

Press **Publish** when you are ready. The same destination list is used for buttons, banners and footer links.

## Showing or hiding subjects

- **On the whole website:** Admin > Website management > **Logo, colours & theme**, switch **Show subjects on the website** off and publish.
  Subjects leave the homepage, menu, footer, course cards and the Subjects page. Classes, notes and tests keep working.
- **On one course:** Admin > Website management > **Courses**, edit the course, switch **Show these subjects** off and publish.

Do not unpublish courses or subjects to hide them. An unpublished course cannot be bought, and unpublished subjects lose their
names on the student timetable, notes and tests. Students can still open the courses they already have under **My courses**.
A student with one course sees it there straight away; with more, they pick from their own list.

## WhatsApp button

Open Admin > Website management > **Contact page**, enter your **WhatsApp number** and publish. The green button then appears on
every page of the website, in the Contact menu and in the footer. Clear the number to remove it. It opens a chat on
your phone; it costs nothing and does not send automatic messages.

## Registration popup

When someone opens the website, the student registration form appears after a moment. It shows once per visit and never to
people who are signed in. To stop it, open Admin > Website management > **Logo, colours & theme**, switch
**Registration popup** off and publish.

## Light, dark and colour themes

The palette button at the top of every page lets each visitor choose System, Light or Dark and one of 12 colours.
The choice is kept on that device and changes nothing for anyone else.

To set what new visitors see first, open Admin > Website management > **Logo, colours & theme** and choose
**Theme for new visitors** and **Colour for new visitors**. The two custom colours there belong to the Chocolate theme.
Banner overlay and gradient colours follow the visitor's colour until you change them from their starting values.
