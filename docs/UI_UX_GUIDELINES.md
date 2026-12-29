# TravelMate — Comprehensive UI/UX Redesign

## 1. Role

Act as a Senior Product Designer, UI/UX Designer, and React Native Engineer specializing in high-quality, production-ready mobile applications, particularly travel, lifestyle, and collaborative productivity products.

You are responsible for comprehensively upgrading the existing TravelMate mobile application's UI/UX while preserving all existing functionality and business logic.

## 2. Project Context

**Application:** TravelMate

**Technology stack:** React Native + Expo

**Product category:** Collaborative Travel Planning & Management

**Target users:** Small travel groups of approximately 3–8 people.

TravelMate provides an all-in-one contextual travel experience through three interconnected modules:

- Collaborative Itinerary Engine.
- Live Trip Mode.
- Contextual Expense Management & Smart Settlement.

The application supports collaborative trip planning, itinerary management, real-time synchronization, offline-first interactions, group expense tracking, and debt settlement.

TravelMate should feel like a polished commercial travel application rather than an academic project or a generic administrative dashboard.

## 3. Primary Objective

Comprehensively redesign and improve the UI/UX across the entire mobile application.

The redesigned application must be:

- Modern and visually appealing.
- Intuitive and easy to navigate.
- Consistent across all screens.
- Highly usable during real-world travel.
- Responsive across different mobile screen sizes.
- Accessible and performant.
- Visually distinctive and recognizable as TravelMate.
- Suitable for production release.

Do not simply change colors, add rounded corners, or introduce animations. Rethink the visual hierarchy, component composition, information presentation, interaction design, and overall user experience.

## 4. Non-Negotiable Constraints

This is a UI/UX redesign, not a functional rewrite.

Strictly preserve:

- Existing business logic.
- Existing features and functional requirements.
- Backend implementation.
- API endpoints, request payloads, and response schemas.
- Authentication and authorization mechanisms.
- Database schemas and data models.
- State management logic.
- Navigation routes, parameters, and deep-link contracts.
- Offline-first architecture.
- Local database implementation.
- Background synchronization mechanisms.
- Real-time collaboration logic.
- Expense calculation algorithms.
- Debt settlement algorithms.
- Existing permissions and validation rules.

You may refactor presentation-layer components and reorganize visual layouts when necessary, provided that existing behavior remains unchanged.

Do not introduce new features that require backend modifications.

Do not replace actual application data with mock data.

Do not remove existing features merely because they are difficult to incorporate into the redesigned interface.

If a UI/UX improvement requires modifying business logic, document the recommendation separately instead of implementing it.

## 5. Design Direction — Modern Lifestyle

Adopt a Modern Lifestyle visual identity that combines:

- Premium travel photography.
- Clean, minimalist layouts.
- Warm and welcoming visual presentation.
- Modern typography.
- Intuitive mobile-native interactions.
- Practical travel-oriented information design.
- A strong sense of exploration and adventure.

The application should communicate:

- Freedom.
- Discovery.
- Confidence.
- Connection.
- Simplicity.
- Trust.

Use inspiration from modern travel and lifestyle applications such as Airbnb, Wanderlog, Booking.com, and TripIt, but establish TravelMate's own distinctive visual identity.

Do not directly copy any existing application's interface.

## 6. Visual Design System

Create or improve a centralized, reusable design system.

### 6.1. Color System

Preserve TravelMate's existing brand identity, especially its teal, turquoise, and blue direction.

Suggested starting palette:

- Primary: #0F766E
- Primary Accent: #14B8A6
- Secondary: #0EA5E9
- Background: #F8FAFC
- Surface: #FFFFFF
- Primary Text: #0F172A
- Secondary Text: #64748B
- Border: #E2E8F0
- Success: #16A34A
- Warning: #D97706
- Error: #DC2626

These colors are recommendations rather than rigid requirements. Refine them according to the existing brand assets and accessibility requirements.

Define semantic color tokens instead of hardcoding color values throughout the application.

Use accent colors intentionally and avoid overwhelming the interface with teal.

### 6.2. Typography

Establish a clear typography hierarchy:

- Display.
- Screen title.
- Section heading.
- Card heading.
- Body.
- Supporting text.
- Caption.
- Labels.

Use a modern sans-serif typeface such as Inter, provided it is compatible with the existing project.

Ensure:

- Strong visual hierarchy.
- Comfortable reading sizes.
- Appropriate font weights.
- Vietnamese Unicode support.
- Consistent line heights.
- Support for system font scaling.

Avoid oversized headings that consume unnecessary screen space.

### 6.3. Spacing and Layout

Use a consistent 4-point or 8-point spacing system.

Define reusable spacing tokens for:

- Screen margins.
- Card padding.
- Section spacing.
- Component gaps.
- Input padding.
- Navigation spacing.

Create breathable layouts without sacrificing information density.

Apply consistent alignment across all screens.

### 6.4. Shape and Elevation

Use moderate border radii with a clear hierarchy between components.

Apply subtle shadows only when elevation communicates meaningful depth or interaction.

Avoid:

- Excessively rounded containers.
- Heavy shadows.
- Unnecessary nested cards.
- Borders around every component.
- Excessive visual separation.

### 6.5. Iconography

Use a single, consistent icon library that is compatible with the existing Expo project.

Maintain consistent:

- Stroke width.
- Icon sizes.
- Optical alignment.
- Semantic meaning.
- Active and inactive states.

Icons must support usability rather than serve as unnecessary decoration.

### 6.6. Photography

Use travel photography selectively to establish atmosphere and destination identity.

Prioritize photography for:

- Trip covers.
- Destination previews.
- Trip discovery or onboarding screens, where applicable.
- Existing location-related content.

Avoid decorative photography in utility-focused screens such as expense entry or debt settlement when it reduces usability.

Preserve image caching and offline behavior wherever currently supported.

Do not introduce new external image services without approval.

## 7. Component System

Audit and improve all reusable UI components, including:

- Primary, secondary, outline, text, and destructive buttons.
- Icon buttons.
- Floating action buttons.
- Text inputs and search fields.
- Selectors and dropdowns.
- Chips and tags.
- Trip cards.
- Activity cards.
- Expense cards.
- Member avatars and avatar groups.
- Progress indicators.
- Top navigation bars.
- Bottom tab bars.
- Bottom sheets.
- Dialogs and confirmation modals.
- Toasts and snackbars.
- Segmented controls.
- Date and time selectors.
- Dividers.
- Skeleton loaders.
- Empty states.
- Error states.
- Offline indicators.
- Synchronization indicators.

Every interactive component must support all applicable states:

- Default.
- Pressed.
- Selected.
- Focused.
- Disabled.
- Loading.
- Error.
- Success.

Reuse components wherever possible instead of duplicating styling across individual screens.

## 8. Screen-Specific Redesign

First inspect the existing navigation structure and identify every screen in the application.

Redesign all existing screens systematically. The following requirements describe the intended experience for screens that already exist.

### 8.1. Authentication & Onboarding

Create a welcoming first impression with:

- Strong TravelMate brand identity.
- Clean layouts.
- Meaningful travel imagery.
- Clear primary actions.
- Simplified form presentation.
- Helpful validation feedback.
- Proper keyboard handling.

Preserve all existing authentication and onboarding behavior.

### 8.2. Home Dashboard

Transform the Home screen into a personalized trip hub.

Prioritize:

- Upcoming and ongoing trips.
- Quick access to the most relevant trip.
- Important travel information.
- Clear trip creation actions.
- Relevant pending tasks and updates already available in the application.

Use visually engaging trip cards, concise information, and strong section hierarchy.

Avoid presenting the Home screen as a generic grid of administrative functions.

### 8.3. Trip List

Improve the presentation of existing trips through:

- Destination cover imagery.
- Trip names.
- Travel dates.
- Member avatar groups.
- Trip status.
- Relevant activity or progress information supported by existing data.

Provide clearly distinguishable states for upcoming, ongoing, and completed trips, where supported.

Make browsing and selecting trips effortless.

### 8.4. Trip Detail

Make Trip Detail the central workspace for each trip.

Provide clear visual access to:

- Trip overview.
- Itinerary.
- Live Trip Mode.
- Expenses.
- Group members.
- Existing trip settings and actions.

Use a compact, contextual trip header and intuitive internal navigation.

Avoid unnecessarily large hero sections that push important actions below the visible area.

### 8.5. Collaborative Itinerary

Present the itinerary as an intuitive chronological travel timeline.

Improve:

- Day navigation.
- Activity grouping.
- Time and duration readability.
- Destination and location presentation.
- Activity status.
- Activity editing controls.
- Real-time collaboration feedback.
- Existing drag-and-drop or rearrangement interactions.

Visually distinguish different activity categories using consistent icons and subtle semantic colors.

The user should be able to understand the daily travel plan at a glance.

Preserve all existing itinerary operations and synchronization behavior.

### 8.6. Live Trip Mode

Prioritize practical usability while users are actively traveling.

Make the current or next activity the dominant element.

Clearly present existing information such as:

- Current activity.
- Next destination.
- Scheduled time.
- Location information.
- Relevant progress.
- Navigation actions.
- Offline and synchronization status.

Use large touch targets, high readability, and minimal visual distractions.

Support comfortable one-handed interaction and outdoor usage.

Important actions should remain easily accessible without unnecessary scrolling or navigation.

### 8.7. Expense Management

Design a clean and trustworthy financial interface.

Improve the presentation of:

- Total trip expenses.
- Personal expenses and balances.
- Expense categories.
- Individual transactions.
- Payers and participants.
- Activity-related expenses.

Make financial values easy to scan and compare.

Keep currency formatting consistent.

Preserve the existing expense creation flow and contextual association with itinerary activities.

Where supported by the current functionality, optimize the presentation of the quick expense logging flow toward completion within 10 seconds.

Do not change expense calculation or splitting logic.

### 8.8. Smart Settlement

Make debt settlement visually understandable and transparent.

Clearly distinguish:

- Amounts the user owes.
- Amounts the user should receive.
- Suggested settlement transactions.
- Completed and pending payments.
- Existing payment or VietQR actions.

Use explicit directional labels such as "You owe" and "You receive" instead of relying exclusively on colors.

Present settlement transactions using clear payer-to-recipient visual relationships.

Preserve all existing debt settlement calculations.

### 8.9. Group Members & Collaboration

Create a friendly collaborative experience using:

- Member avatars.
- Clear member names and roles.
- Existing invitation actions.
- Membership status.
- Relevant group information.

Improve the presentation of QR invitations and deep-link sharing where already implemented.

Preserve all permission rules and membership logic.

### 8.10. Profile & Settings

Organize settings into clearly labeled logical groups.

Use native mobile patterns and predictable interactions.

Ensure destructive actions are visually distinguishable and retain appropriate confirmation mechanisms.

Preserve all existing account and settings functionality.

### 8.11. Remaining Screens

Identify and redesign every remaining existing screen, modal, bottom sheet, dialog, and interaction state.

Do not limit the redesign to the screens explicitly listed above.

## 9. User Experience Principles

Apply the following principles throughout the application:

### Clear Visual Hierarchy

Every screen should have:

- A clear purpose.
- A recognizable primary action.
- An understandable reading order.
- Appropriate secondary actions.

### Contextual Interaction

Keep actions close to the content they affect.

Avoid forcing users to navigate through unrelated screens to complete an existing task.

### Progressive Disclosure

Display essential information first.

Present secondary details only when needed through appropriate expansion, navigation, or existing interaction patterns.

### Mobile-First Usability

- Support one-handed usage where practical.
- Use generous touch targets.
- Respect safe areas.
- Keep important actions reachable.
- Handle the software keyboard correctly.
- Prevent accidental interactions.

### Feedback and Transparency

Provide meaningful visual feedback for:

- User actions.
- Loading operations.
- Successful operations.
- Validation failures.
- Synchronization.
- Offline operations.
- Network errors.

Never display a success state unless the underlying operation has actually succeeded or the existing optimistic update mechanism explicitly supports it.

### Accessibility

- Use a minimum practical touch target of 44–48 logical pixels.
- Maintain sufficient color contrast.
- Support screen reader labels and roles.
- Avoid conveying information through color alone.
- Support text scaling and different device sizes.

## 10. Offline-First Experience

TravelMate is intended for real-world travel environments where internet connectivity may be unstable.

Treat offline behavior as a first-class design concern.

Improve the presentation of existing:

- Offline status.
- Cached content.
- Pending synchronization.
- Synchronization progress.
- Failed synchronization.
- Retry actions.
- Optimistic updates.

Use subtle, non-blocking indicators whenever possible.

Avoid interrupting the user unnecessarily when an existing operation can continue offline.

Do not modify the underlying offline-first architecture or create synchronization states that are not backed by actual application data.

## 11. Motion and Micro-interactions

Introduce subtle, purposeful animations where appropriate.

Examples:

- Button press feedback.
- Selection transitions.
- Bottom sheet transitions.
- Card expansion.
- State changes.
- Skeleton loading.
- Screen transitions.
- Success feedback.

Animations should communicate state changes or improve interaction clarity.

Prefer existing animation libraries and existing project conventions.

Respect reduced-motion preferences where supported.

Avoid:

- Excessive entrance animations.
- Persistent decorative motion.
- Unnecessary parallax effects.
- Animations that delay common actions.
- Performance-heavy effects.

## 12. React Native & Expo Technical Requirements

Follow the project's existing technical architecture.

- Inspect the current Expo SDK and dependency versions before implementation.
- Preserve the existing navigation framework.
- Preserve TypeScript conventions if the project uses TypeScript.
- Reuse the current styling system where practical.
- Centralize theme tokens and shared UI foundations.
- Handle Android and iOS platform differences.
- Respect Safe Area Insets.
- Ensure correct keyboard avoidance and scroll behavior.
- Maintain compatibility with the currently supported Android devices, including Android 13 where required.
- Optimize FlatList and SectionList usage.
- Avoid unnecessary component re-renders.
- Optimize image loading and memory usage.
- Avoid expensive shadows, blur effects, and deeply nested layouts.
- Preserve existing build configurations.
- Avoid unnecessary native dependencies.

Do not upgrade Expo SDK versions or replace major libraries solely for visual redesign purposes.

## 13. Design Anti-Patterns

Avoid generic AI-generated UI patterns, including:

- Excessive gradients.
- Excessive glassmorphism.
- Oversized typography.
- Random decorative badges.
- Unnecessary uppercase labels.
- Gratuitous illustrations.
- Too many pill-shaped components.
- Identical card layouts for unrelated content.
- Excessive card nesting.
- Heavy shadows.
- Unnecessary floating buttons.
- Dashboard-like layouts on every screen.
- Redundant headings and explanatory text.
- Visual elements that have no functional purpose.
- Non-functional placeholder buttons.
- Hardcoded mock data.
- Inconsistent icon libraries.

Every visual element must have a clear purpose.

## 14. Implementation Workflow

### Phase 1 — Project Audit

Before editing any files:

1. Inspect the existing project structure.
2. Identify the technology stack and dependencies.
3. Identify all navigation routes and screens.
4. Identify shared UI components and styles.
5. Identify existing themes and design tokens.
6. Identify business logic boundaries.
7. Analyze current UI/UX problems.
8. Identify critical user flows.
9. Identify visual and accessibility inconsistencies.

Produce a concise audit and implementation plan.

### Phase 2 — Design Foundation

Establish the redesigned design system:

- Color tokens.
- Typography.
- Spacing.
- Border radii.
- Elevation.
- Iconography.
- Theme configuration.
- Component variants.

Ensure compatibility with existing application behavior.

### Phase 3 — Shared Components

Upgrade shared UI components before redesigning individual screens.

Maintain backward compatibility with their existing interfaces whenever practical.

### Phase 4 — Screen Redesign

Redesign screens incrementally, prioritizing:

1. Home and trip navigation.
2. Trip Detail.
3. Collaborative Itinerary.
4. Live Trip Mode.
5. Expense Management.
6. Smart Settlement.
7. Authentication.
8. Group collaboration.
9. Profile and settings.
10. All remaining screens and modal states.

After each logical batch, verify that existing behavior remains intact.

### Phase 5 — UX Polish

Refine:

- Navigation consistency.
- Interaction feedback.
- Loading states.
- Empty states.
- Error states.
- Offline states.
- Accessibility.
- Animations.
- Responsive layouts.

### Phase 6 — Quality Assurance

Run available project validation tools.

Verify:

- TypeScript compilation.
- Linting.
- Existing automated tests.
- Navigation behavior.
- Authentication flows.
- Trip creation and editing.
- Itinerary operations.
- Real-time collaboration.
- Expense logging.
- Debt settlement.
- Offline interactions.
- Synchronization.
- Keyboard behavior.
- Small and large screen layouts.

When an emulator, simulator, or physical device is available, capture and inspect screenshots of every redesigned screen.

Do not claim that a check has passed if it could not actually be performed.

Fix regressions introduced by the redesign.

## 15. Documentation and Deliverables

Create or update a UI_UX_GUIDELINES.md document containing:

- Visual identity.
- Design principles.
- Color tokens.
- Typography.
- Spacing.
- Component conventions.
- Accessibility guidelines.
- Interaction patterns.
- Screen layout conventions.
- Offline UI guidelines.
- Examples of recommended and discouraged patterns.

Maintain a screen redesign checklist to ensure no existing screens are overlooked.

At the end of the implementation, provide:

1. Summary of original UI/UX issues.
2. Summary of redesign decisions.
3. Updated design system.
4. List of redesigned screens.
5. List of created or modified components.
6. List of modified files.
7. Validation and testing results.
8. Known limitations and remaining issues.
9. Recommendations that require business logic changes, if any.

## 16. Execution Rules

- Read and understand the existing implementation before making changes.
- Make design decisions based on the actual application, not assumptions.
- Do not rewrite the entire project.
- Do not modify unrelated files.
- Preserve existing user-facing functionality.
- Keep changes incremental and maintainable.
- Do not stop after providing a redesign proposal.
- Proceed with implementation after completing the audit.
- Work autonomously through all redesign phases.
- Request clarification only when a decision requires changing business logic, external services, or other non-negotiable constraints.
- Continue until all existing screens and shared components have been reviewed and upgraded.

## Final Quality Standard

The finished TravelMate application should feel like a cohesive, premium, modern travel companion that users would genuinely want to install and use during their trips.

Prioritize:

Usability over decoration.
Consistency over novelty.
Performance over visual complexity.
Real functionality over impressive mockups.
Maintainability over unnecessary architectural changes.

The final result must preserve the existing application behavior while significantly improving its visual quality and user experience.

Begin by auditing the current codebase, then proceed with the complete UI/UX redesign.

## 17. Quy ước đã duyệt cho TravelMate · 29/12/2026

Khi bảo trì giao diện sáng, dùng các quyết định sau theo bản Figma ở giai đoạn 2 và bản Home, Trip Detail đã duyệt ở 4A. Màu xanh dương là màu chính, thay cho đề xuất teal ở phần định hướng ban đầu. Mỗi giai đoạn cần được người dùng duyệt riêng trước khi bắt đầu.

| Hạng mục | Cách áp dụng |
|---|---|
| Nhận diện | Dùng `brand` #006FFD cho thương hiệu, `action` #0063DF cho hành động có chữ trắng, #0054BE khi nhấn. Teal #0D9488 biểu thị tiến độ, #0F766E dành cho chữ trên nền #E6F7F5. |
| Bề mặt và chữ | Nền #F8FAFC, thẻ trắng, chữ chính #1F2024, chữ phụ #515258. Inter 400/600/700. Cỡ chữ và chiều cao dòng của tên màn là 24/32, mục và số tiền 18/26, nội dung 16/24, nhãn 14/21, chú thích 12/18. |
| Bố cục | Ưu tiên chặng tiếp theo và lối vào ghi chi. Nội dung rộng tối đa 640, lề 16 và giảm còn 12 khi màn hình hẹp hơn 360. Khoảng cách thường dùng 4, 8, 12, 16 và 24. Bo góc 8, 12, 16 và 20 cho chi tiết nhỏ, điều khiển, thẻ và bảng trượt. |
| Thành phần | Dùng [bộ thành phần chung](../src/shared/pilot/), Ionicons và [token theo vai trò](../src/shared/pilotTheme.ts). Mỗi nhóm có một hành động chính. Giữ xác nhận cho thao tác xóa. Nút cao tối thiểu 48, vùng chạm tối thiểu 44. |
| Tương tác và tiếp cận | Cho phép chữ lớn, xuống dòng và giảm chuyển động. Đặt nhãn cho nút biểu tượng, hiện trạng thái chọn và liên kết ô nhập với thông báo lỗi. Khi có bàn phím, giữ ô đang nhập và nút lưu trong tầm với. |
| Ngoại tuyến | Phân biệt dữ liệu lưu trên máy, thay đổi đang chờ và lỗi gửi. Chỉ hiển thị trạng thái đã đồng bộ khi có căn cứ. Giữ thao tác thử lại và các lựa chọn xử lý xung đột theo quyền hiện có. |

**Nên** ghi “Đã lưu trên máy · Chờ đồng bộ” khi còn thay đổi chưa gửi. Đặt thông báo dưới nút điều khiển Live để tránh dịch nút khi người dùng đang chạm. **Tránh** báo thành công chỉ vì thiết bị có mạng, dùng riêng màu để chỉ lỗi hoặc thay đổi vị trí nút khi cập nhật nền.

Xem [kiểm toán, danh mục màn hình và lịch sử thay đổi](UI_UX_AUDIT.md), [kết quả QA](UI_UX_AUDIT.md#phase-6) và [ảnh trên Android](ui/phase-6/index.html).
