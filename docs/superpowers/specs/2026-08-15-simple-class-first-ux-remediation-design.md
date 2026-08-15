# LinguaLoop Simple Class-First UX Remediation Design

**Date:** 2026-08-15
**Status:** Approved direction
**Scope:** User-facing information architecture, terminology, navigation, core teacher and learner workflows, responsive behavior, accessibility, and visual consistency.

## 1. Objective

Make LinguaLoop understandable without explaining its data model. A learner should immediately know which class they belong to, who teaches it, what to do next, and how to request another class. A teacher should immediately know which class they are managing, how students join, how to find a student, and how to create, edit, preview, publish, and assign content.

The product keeps its warm Vibrant Scholastic identity. The change is a focused evolution, not a visual rebrand.

## 2. Product-language decision

“Workspace” is removed from the user experience.

- Users see **class**, **school**, **role**, and **current class**.
- A multi-membership chooser is titled **Choose a class** and explains the role on each class card.
- Teachers switch classes. Users with both teacher and learner roles switch role and class together through the same chooser.
- Empty, error, notification, account, and administrative copy uses class or school language.

Tenant isolation remains intact. Internally, a session continues to be scoped by an active membership containing user, role, school, and class identifiers. Removing the visible workspace concept must not weaken authorization or merge data across classes.

The pnpm `workspace:*` dependency protocol is unrelated package-manager terminology and remains unchanged.

## 3. Design principles

1. **One obvious next action.** Dashboards prioritize the most important task instead of presenting equally weighted card grids.
2. **Class first.** Current class context is visible in the shell and all class-scoped pages.
3. **Short navigation.** Top-level navigation represents user goals, not every database feature.
4. **Progressive disclosure.** Secondary tools live inside section hubs and local tabs.
5. **Plain language.** Use “Students,” not “Student roster,” and explain membership states where they matter.
6. **Persistent work.** Editors expose clear draft, saved, validation, and publishing states.
7. **Accessible by default.** Every control is named, keyboard-operable, responsive, and at least 44 by 44 pixels where touched.
8. **Warm but disciplined.** Preserve typography, color, and skill accents while reducing repeated glass cards, decorative empty space, and competing calls to action.

## 4. Target information architecture

### 4.1 Learner navigation

Primary navigation has five destinations:

1. **Home**: today’s next lesson, due review, due test, and recent feedback.
2. **Learn**: lessons, study plan, review queue, practice, and adding a study session through local tabs or actions.
3. **My class**: class identity, teacher, school, term, membership status, messages, and class-change actions.
4. **Progress**: skill evidence, test history, targets, achievements, and challenges.
5. **Messages**: conversations with the teacher.

Notifications and Account remain header actions. Leaderboard and Challenges become secondary tabs in Progress rather than permanent global destinations.

### 4.2 Teacher navigation

Primary navigation has six destinations:

1. **Home**: pending requests, grading work, upcoming due dates, and recent class activity.
2. **Class**: class overview, students, join requests, invitations, class code, and class settings.
3. **Content**: lessons, tests, and reusable items through local tabs.
4. **Assignments**: assignments and grading through local tabs.
5. **Insights**: reports, student progress, levels, leaderboard, and challenges.
6. **Messages**: class and learner conversations.

Notifications, Account, role switching, class switching, and Admin access remain in the header/account menu. They do not consume primary navigation slots.

### 4.3 Desktop and mobile shell

- Desktop uses a scrollable sidebar with the short primary navigation.
- The context card says “Current class” and shows class, school, and role.
- The current-class control opens the class chooser when more than one membership exists.
- Mobile uses a compact header plus four high-frequency bottom destinations and a labeled More drawer for remaining destinations.
- Header controls always include Notifications and the Account menu containing Account, change class or role, and Log out.
- Menus and drawers trap focus, close on Escape, restore focus, lock background scrolling, and announce their state.

## 5. Core journey designs

### 5.1 Sign in and class selection

```text
Sign in
  -> one active membership: enter the correct role home
  -> multiple active memberships: Choose a class
  -> no active membership: Join a class
```

The chooser groups entries by school, shows class and role, and uses “Continue learning” or “Manage class” rather than “Continue as workspace.” Selecting an entry rotates the active membership-backed session exactly as today.

The legacy `/workspaces` URL redirects to `/choose-class`. Old internal links and notification payloads are migrated or remain safely redirected during the transition.

### 5.2 Learner class journey

The My Class page becomes a useful class home:

- Class name, teacher, school, term, and active or pending status.
- Primary actions: Message teacher and View class lessons.
- Membership explanation in plain language.
- A “Join or request another class” action that does not silently remove current access.
- Pending request card with requested class, teacher, date, status, and cancel action.
- Rejected or expired states with a clear retry path.

### 5.3 Teacher class and students journey

The Class hub explains that Students are learners enrolled in the current class.

- Overview summarizes active students, pending requests, invitations, and current join-code status.
- Students tab provides labeled search, filters, responsive rows/cards, pagination, and direct student profiles.
- Requests tab explains that learners who enter a code wait for approval.
- Add student opens one clear flow: enter an email, then add an existing learner or create a time-limited invitation.
- Invite area supports copy, resend, revoke, expiry, and status feedback.
- Join-code area supports copy and rotation with a confirmation dialog.
- Teacher can switch classes from the context control without leaving a misleading “workspace” state.

### 5.4 Lesson authoring journey

```text
Content > Lessons
  -> New lesson or open lesson
  -> Edit draft
  -> Preview student view
  -> Publish version
  -> Assign to class or selected learners
```

The lesson detail page shows the latest content, resources, items, assignment state, and student preview. Version history is secondary. “Edit as new version” becomes “Edit lesson”; the supporting text explains that published assignments remain unchanged.

The editor uses clear sections for Basics, Lesson items, Resources, and Publish. It includes:

- Named level and item-field selects.
- Editable and reorderable items.
- Resource title plus validated URL.
- Sticky save bar on desktop and mobile.
- Save draft, Preview, and Publish actions with explicit status.
- Recoverable errors that preserve entered data and clear pending state.
- AI suggestion as an optional secondary action with review-before-apply and undo.

The same authoring interaction pattern is applied to tests where equivalent gaps exist.

### 5.5 Home and next-action hierarchy

Learner Home prioritizes one “Continue learning” action, followed by due review and due test. Teacher Home prioritizes pending requests, grading, and assignments needing attention. Counts link to their destination. Repeated notifications do not occupy a full competing dashboard section when the notification icon already exposes the inbox.

Unknown levels use an explanatory empty state and assessment action, not an empty progress bar that appears to represent failure.

## 6. Visual and component system

- Keep Lexend/Inter typography, orange primary, and per-skill colors.
- Use a flatter page hierarchy: one page surface, limited elevated cards, and borders or section dividers for related content.
- Standardize page headers, section tabs, empty states, status badges, action bars, form fields, searchable lists, and responsive data cards in `@lingualoop/ui` or shared web components.
- Use the existing local icon strategy in the first pass. Replace the hand-maintained registry with a packaged icon library only if the dependency is added deliberately and bundle/accessibility checks pass.
- Prevent action-label wrapping with content-sized buttons or responsive full-width actions.
- Add a documented dark-theme token strategy only after the light-theme hierarchy is consistent. Dark mode is not required to complete the class-first usability pass.

## 7. Terminology migration boundary

Rename application concepts that can leak into UI or public contracts:

- `WorkspaceSummary` -> `ClassMembershipSummary`
- `workspaceCount` -> `membershipCount`
- `listWorkspaces` -> `listClassMemberships`
- `selectWorkspace` -> `selectClassMembership`
- `workspaceDestination` -> `roleDestination`
- `rotateSessionWorkspace` -> `rotateSessionMembership`
- `workspace_unavailable` -> `membership_unavailable`
- `/workspaces` -> `/choose-class`

The database does not need a destructive migration because `Membership`, `ClassGroup`, and organization boundaries are already the correct source of truth. Compatibility redirects and tests protect existing links and sessions during the rename.

## 8. Accessibility and responsive requirements

- Zero serious or critical automated accessibility violations in shell, class management, lesson editor, lesson detail, learner home, and class chooser.
- Every input and select has a programmatic label.
- Keyboard focus is visible and logical; overlays implement dialog behavior.
- Mutation feedback uses `role=status`, `role=alert`, or live regions as appropriate.
- Desktop sidebar and mobile drawer scroll independently without clipping actions.
- Tables become labeled cards on narrow screens when actions would be hidden.
- Long labels never collide, truncate critical meaning, or create horizontal page scrolling at 320 CSS pixels.
- Reduced-motion preferences are respected.

## 9. Error and recovery behavior

- Failed class switches leave the current session valid and show a safe message.
- Failed saves preserve editor input and re-enable actions.
- Duplicate invitation or join submissions resolve idempotently.
- Unauthorized class, learner, content, or assignment access reveals no cross-tenant existence.
- Empty states always explain why the surface is empty and expose the next authorized action.
- Destructive changes require an accessible confirmation and report the final result.

## 10. Delivery order

1. Terminology and active-membership boundary.
2. Shell and role-based information architecture.
3. Class chooser, learner My Class, and teacher Class/Students hub.
4. Lesson and test authoring/detail improvements.
5. Dashboard hierarchy, notifications, and empty states.
6. Cross-screen component, responsive, accessibility, and visual-consistency sweep.
7. Full regression, browser visual QA, and requirements-matrix update.

Each slice must remain deployable and preserve role, tenant, and privacy tests.

## 11. Acceptance criteria

- No user-facing occurrence of “workspace” remains in the application, email/outbox copy, errors, notifications, or E2E expectations.
- A learner can identify class, teacher, school, and membership state from My Class without using Account.
- A learner can request a class and a teacher can approve it; a teacher can also add or invite a learner from the Class hub.
- A teacher can search students by name or email and understand what the Students page represents.
- A teacher can open, edit, preview, save, publish, and assign a lesson without losing work on recoverable errors.
- Notifications and Log out are always reachable from the authenticated header.
- Primary navigation contains no more than five learner or six teacher destinations.
- The shell does not clip navigation at 1024 by 768 or on supported mobile viewports.
- Critical pages pass component, E2E, tenant/privacy, accessibility, lint, type/build, and visual QA gates.
