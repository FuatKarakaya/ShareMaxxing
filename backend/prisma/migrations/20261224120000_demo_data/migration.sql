-- Demo data for the live demo on 25.12.2026 (see the team's demo plan).
--
-- Data only: no tables, columns or constraints change.
-- * Skipped on test databases (name ends in _test, see scripts/database-config.ts),
--   so CI and `npm test` never see these rows.
-- * Skipped if any demo account already exists, so it never fails a deploy.
-- * All demo accounts use the password: Sunum2026!
-- * Seeded payments use fake iyzico IDs. Releasing them works (ledger only), but a
--   refund of a seeded payment would fail at iyzico: do not cancel seeded bookings.
-- * UUID groups 301-311 do not collide with seed.ts (1-11), seed-mock.ts (101-111)
--   or seed-demo.ts (201-211).

DO $$
DECLARE
  pw CONSTANT text := 'scrypt$32768$8$3$70a43a42196debe48cc2db9c9c02261c$ccd4a2bde31701bb76b1be87a8d34bdb81ce378a2dbc4fdfd5fe9e89c1316de370e89bfa0b309d3f4d8dc62454b4e9dd439c9bcd66e473a4c976da0ff66eb020';

  -- users
  u_kerem CONSTANT uuid := '00000301-0000-4000-8000-000000000001';
  u_selin CONSTANT uuid := '00000301-0000-4000-8000-000000000002';
  u_emre  CONSTANT uuid := '00000301-0000-4000-8000-000000000003';
  u_ozan  CONSTANT uuid := '00000301-0000-4000-8000-000000000004';
  u_melis CONSTANT uuid := '00000301-0000-4000-8000-000000000005';
  u_bora  CONSTANT uuid := '00000301-0000-4000-8000-000000000006';
  u_ece   CONSTANT uuid := '00000301-0000-4000-8000-000000000007';
  u_gizem CONSTANT uuid := '00000301-0000-4000-8000-000000000008';
  u_hakan CONSTANT uuid := '00000301-0000-4000-8000-000000000009';

  -- trips
  t_p1 CONSTANT uuid := '00000302-0000-4000-8000-000000000001'; -- Ankara → İstanbul, completed
  t_p2 CONSTANT uuid := '00000302-0000-4000-8000-000000000002'; -- İstanbul → Kocaeli, completed
  t_1  CONSTANT uuid := '00000302-0000-4000-8000-000000000003'; -- T1 İstanbul → Eskişehir, departed
  t_2  CONSTANT uuid := '00000302-0000-4000-8000-000000000004'; -- T2 İstanbul → Ankara, full
  t_3  CONSTANT uuid := '00000302-0000-4000-8000-000000000005'; -- T3 İstanbul → Ankara, 1 free seat
  t_3b CONSTANT uuid := '00000302-0000-4000-8000-000000000006'; -- T3b İstanbul → Ankara, other driver
  t_4  CONSTANT uuid := '00000302-0000-4000-8000-000000000007'; -- T4 İstanbul → Bursa, askıda bilet
  t_5  CONSTANT uuid := '00000302-0000-4000-8000-000000000008'; -- T5 İstanbul → Edirne, open request

  -- bookings
  b_p1_selin CONSTANT uuid := '00000303-0000-4000-8000-000000000001';
  b_p1_bora  CONSTANT uuid := '00000303-0000-4000-8000-000000000002';
  b_p2_emre  CONSTANT uuid := '00000303-0000-4000-8000-000000000003';
  b_p2_ece   CONSTANT uuid := '00000303-0000-4000-8000-000000000004'; -- funded seat
  b_1_selin  CONSTANT uuid := '00000303-0000-4000-8000-000000000005';
  b_1_bora   CONSTANT uuid := '00000303-0000-4000-8000-000000000006';
  b_2_bora   CONSTANT uuid := '00000303-0000-4000-8000-000000000007';
  b_3_selin  CONSTANT uuid := '00000303-0000-4000-8000-000000000008';

  -- askıda bilet requests
  r_p2_ece CONSTANT uuid := '00000304-0000-4000-8000-000000000001';
  r_5_ece  CONSTANT uuid := '00000304-0000-4000-8000-000000000002';

  -- payments
  p1 CONSTANT uuid := '00000305-0000-4000-8000-000000000001';
  p2 CONSTANT uuid := '00000305-0000-4000-8000-000000000002';
  p3 CONSTANT uuid := '00000305-0000-4000-8000-000000000003';
  p4 CONSTANT uuid := '00000305-0000-4000-8000-000000000004';
  p5 CONSTANT uuid := '00000305-0000-4000-8000-000000000005';
  p6 CONSTANT uuid := '00000305-0000-4000-8000-000000000006';
  p7 CONSTANT uuid := '00000305-0000-4000-8000-000000000007';
  p8 CONSTANT uuid := '00000305-0000-4000-8000-000000000008';

  -- housing listings
  h_kerem CONSTANT uuid := '00000307-0000-4000-8000-000000000001';
  h_gizem CONSTANT uuid := '00000307-0000-4000-8000-000000000002';
  h_emre  CONSTANT uuid := '00000307-0000-4000-8000-000000000003';
  h_bora  CONSTANT uuid := '00000307-0000-4000-8000-000000000004';
  h_ece   CONSTANT uuid := '00000307-0000-4000-8000-000000000005';

  -- forum posts
  f_q_cafeteria CONSTANT uuid := '00000308-0000-4000-8000-000000000001';
  f_a_cafe_1    CONSTANT uuid := '00000308-0000-4000-8000-000000000002';
  f_a_cafe_2    CONSTANT uuid := '00000308-0000-4000-8000-000000000003';
  f_q_course    CONSTANT uuid := '00000308-0000-4000-8000-000000000004';
  f_a_course    CONSTANT uuid := '00000308-0000-4000-8000-000000000005';
  f_q_transport CONSTANT uuid := '00000308-0000-4000-8000-000000000006';
  f_a_transport CONSTANT uuid := '00000308-0000-4000-8000-000000000007';
  f_q_campus    CONSTANT uuid := '00000308-0000-4000-8000-000000000008';

  d_sariyer  uuid;
  d_besiktas uuid;
  d_kadikoy  uuid;
  c_cafeteria uuid;
  c_course    uuid;
  c_transport uuid;
  c_campus    uuid;
BEGIN
  IF current_database() LIKE '%\_test' THEN
    RAISE NOTICE 'demo_data: test database, skipped';
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1 FROM users
    WHERE id IN (u_kerem, u_selin, u_emre, u_ozan, u_melis, u_bora, u_ece, u_gizem, u_hakan)
       OR email IN ('kerem.demo@itu.edu.tr', 'selin.demo@itu.edu.tr', 'emre.demo@itu.edu.tr',
                    'ozan.demo@itu.edu.tr', 'melis.demo@itu.edu.tr', 'bora.demo@itu.edu.tr',
                    'ece.demo@itu.edu.tr', 'gizem.demo@itu.edu.tr', 'hakan.demo@itu.edu.tr')
  ) THEN
    RAISE NOTICE 'demo_data: demo accounts already exist, skipped';
    RETURN;
  END IF;

  SELECT id INTO d_sariyer  FROM istanbul_districts WHERE name = 'Sarıyer';
  SELECT id INTO d_besiktas FROM istanbul_districts WHERE name = 'Beşiktaş';
  SELECT id INTO d_kadikoy  FROM istanbul_districts WHERE name = 'Kadıköy';
  SELECT id INTO c_cafeteria FROM forum_categories WHERE code = 'CAFETERIA';
  SELECT id INTO c_course    FROM forum_categories WHERE code = 'COURSE';
  SELECT id INTO c_transport FROM forum_categories WHERE code = 'TRANSPORT';
  SELECT id INTO c_campus    FROM forum_categories WHERE code = 'CAMPUS_LIFE';

  -- ─────────────── Users ───────────────
  INSERT INTO users (id, email, password_hash, display_name, bio, role, status, email_verified_at, created_at) VALUES
    (u_kerem, 'kerem.demo@itu.edu.tr', pw, 'Kerem Aydın',  'İTÜ İnşaat Mühendisliği. Hafta sonları Ankara ve Eskişehir''e gidiyorum.', 'USER', 'ACTIVE', '2026-12-01 10:00+03', '2026-12-01 10:00+03'),
    (u_selin, 'selin.demo@itu.edu.tr', pw, 'Selin Koç',    'İTÜ Endüstri Mühendisliği öğrencisi.',                                   'USER', 'ACTIVE', '2026-12-01 11:00+03', '2026-12-01 11:00+03'),
    (u_emre,  'emre.demo@itu.edu.tr',  pw, 'Emre Yıldız',  'İTÜ Bilgisayar Mühendisliği, Ayazağa kampüsü.',                         'USER', 'ACTIVE', '2026-12-02 09:00+03', '2026-12-02 09:00+03'),
    (u_ozan,  'ozan.demo@itu.edu.tr',  pw, 'Ozan Şimşek',  'İTÜ Elektrik Mühendisliği. Askıda bilet destekçisi.',                   'USER', 'ACTIVE', '2026-12-02 12:00+03', '2026-12-02 12:00+03'),
    (u_melis, 'melis.demo@itu.edu.tr', pw, 'Melis Aksoy',  'İTÜ Mimarlık öğrencisi.',                                                'USER', 'ACTIVE', '2026-12-03 14:00+03', '2026-12-03 14:00+03'),
    (u_bora,  'bora.demo@itu.edu.tr',  pw, 'Bora Kılıç',   'İTÜ Makine Mühendisliği öğrencisi.',                                     'USER', 'ACTIVE', '2026-12-03 16:00+03', '2026-12-03 16:00+03'),
    (u_ece,   'ece.demo@itu.edu.tr',   pw, 'Ece Uçar',     'İTÜ Kimya Mühendisliği öğrencisi.',                                      'USER', 'ACTIVE', '2026-12-04 10:00+03', '2026-12-04 10:00+03'),
    (u_gizem, 'gizem.demo@itu.edu.tr', pw, 'Gizem Tunç',   'ShareMaxxing topluluk moderatörü.',                                      'MODERATOR', 'ACTIVE', '2026-12-01 09:00+03', '2026-12-01 09:00+03'),
    (u_hakan, 'hakan.demo@itu.edu.tr', pw, 'Hakan Erdem',  'ShareMaxxing platform yöneticisi.',                                      'ADMIN', 'ACTIVE', '2026-12-01 08:00+03', '2026-12-01 08:00+03');

  -- ─────────────── Trips ───────────────
  INSERT INTO trips (id, driver_id, origin_city_code, destination_city_code, departure_at, seat_capacity, price_minor, description, contact_details, status, driver_completed_at, created_at) VALUES
    (t_p1, u_kerem, 6, 34,  '2026-12-13 10:00+03', 3, 30000, 'Ankara Kızılay çıkışlı, İTÜ Ayazağa varışlı.', NULL, 'COMPLETED', '2026-12-13 16:00+03', '2026-12-08 12:00+03'),
    (t_p2, u_kerem, 34, 41, '2026-12-20 18:00+03', 3, 12000, 'Ayazağa kampüs önünden İzmit''e.',             NULL, 'COMPLETED', '2026-12-20 20:30+03', '2026-12-15 10:00+03'),
    (t_1,  u_kerem, 34, 26, '2026-12-24 17:00+03', 3, 25000, 'Ayazağa kampüs önünden Eskişehir otogara. Bagaj yeri var.', 'WhatsApp: 0555 301 00 01', 'PUBLISHED', NULL, '2026-12-20 09:00+03'),
    (t_2,  u_kerem, 34, 6,  '2026-12-26 09:00+03', 1, 30000, 'Sabah erken çıkış, tek koltuk.',               'WhatsApp: 0555 301 00 01', 'PUBLISHED', NULL, '2026-12-21 09:00+03'),
    (t_3,  u_kerem, 34, 6,  '2026-12-26 14:00+03', 2, 30000, 'Maslak çıkışlı İstanbul – Ankara. Yolda bir mola.', 'WhatsApp: 0555 301 00 01', 'PUBLISHED', NULL, '2026-12-21 10:00+03'),
    (t_3b, u_ece,   34, 6,  '2026-12-28 10:00+03', 4, 27500, 'Kadıköy çıkışlı, Ankara AŞTİ varışlı.',        'Telegram: @ecedemo',       'PUBLISHED', NULL, '2026-12-22 11:00+03'),
    (t_4,  u_kerem, 34, 16, '2026-12-27 15:00+03', 3, 20000, 'Ayazağa – Bursa, Osmangazi köprüsü üzerinden.', 'WhatsApp: 0555 301 00 01', 'PUBLISHED', NULL, '2026-12-22 12:00+03'),
    (t_5,  u_kerem, 34, 22, '2026-12-28 09:00+03', 3, 15000, 'İstanbul – Edirne, Selimiye yakınında iniş.',   NULL,                       'PUBLISHED', NULL, '2026-12-22 13:00+03');

  -- ─────────────── Askıda bilet requests ───────────────
  INSERT INTO sponsorship_requests (id, trip_id, recipient_id, amount_minor, status, expires_at, created_at) VALUES
    (r_p2_ece, t_p2, u_ece, 12000, 'FUNDED', '2026-12-20 18:00+03', '2026-12-16 20:00+03'),
    (r_5_ece,  t_5,  u_ece, 15000, 'OPEN',   '2026-12-28 09:00+03', '2026-12-23 12:00+03');

  -- ─────────────── Bookings ───────────────
  INSERT INTO bookings (id, trip_id, passenger_id, sponsorship_request_id, price_minor, status, reservation_expires_at, passenger_completed_at, completed_at, created_at) VALUES
    (b_p1_selin, t_p1, u_selin, NULL,     30000, 'COMPLETED', '2026-12-09 12:15+03', '2026-12-13 15:30+03', '2026-12-13 16:00+03', '2026-12-09 12:00+03'),
    (b_p1_bora,  t_p1, u_bora,  NULL,     30000, 'COMPLETED', '2026-12-10 09:15+03', '2026-12-13 15:45+03', '2026-12-13 16:00+03', '2026-12-10 09:00+03'),
    (b_p2_emre,  t_p2, u_emre,  NULL,     12000, 'COMPLETED', '2026-12-16 11:15+03', '2026-12-20 20:15+03', '2026-12-20 20:30+03', '2026-12-16 11:00+03'),
    (b_p2_ece,   t_p2, u_ece,   r_p2_ece, 12000, 'COMPLETED', '2026-12-17 14:15+03', '2026-12-20 20:20+03', '2026-12-20 20:30+03', '2026-12-17 14:00+03'),
    (b_1_selin,  t_1,  u_selin, NULL,     25000, 'CONFIRMED', '2026-12-21 10:15+03', NULL, NULL, '2026-12-21 10:00+03'),
    (b_1_bora,   t_1,  u_bora,  NULL,     25000, 'CONFIRMED', '2026-12-21 11:15+03', NULL, NULL, '2026-12-21 11:00+03'),
    (b_2_bora,   t_2,  u_bora,  NULL,     30000, 'CONFIRMED', '2026-12-22 09:15+03', NULL, NULL, '2026-12-22 09:00+03'),
    (b_3_selin,  t_3,  u_selin, NULL,     30000, 'CONFIRMED', '2026-12-22 10:15+03', NULL, NULL, '2026-12-22 10:00+03');

  -- ─────────────── Payments (payer = passenger; funded seat: payer = donor Ozan) ───────────────
  INSERT INTO payments (id, booking_id, payer_id, amount_minor, provider_payment_id, provider_transaction_id, idempotency_key, status, held_at, released_at, created_at) VALUES
    (p1, b_p1_selin, u_selin, 30000, 'demo-sunum-payment-01', 'demo-sunum-item-01', '00000311-0000-4000-8000-000000000001', 'RELEASED', '2026-12-09 12:05+03', '2026-12-13 16:00+03', '2026-12-09 12:01+03'),
    (p2, b_p1_bora,  u_bora,  30000, 'demo-sunum-payment-02', 'demo-sunum-item-02', '00000311-0000-4000-8000-000000000002', 'RELEASED', '2026-12-10 09:05+03', '2026-12-13 16:00+03', '2026-12-10 09:01+03'),
    (p3, b_p2_emre,  u_emre,  12000, 'demo-sunum-payment-03', 'demo-sunum-item-03', '00000311-0000-4000-8000-000000000003', 'RELEASED', '2026-12-16 11:05+03', '2026-12-20 20:30+03', '2026-12-16 11:01+03'),
    (p4, b_p2_ece,   u_ozan,  12000, 'demo-sunum-payment-04', 'demo-sunum-item-04', '00000311-0000-4000-8000-000000000004', 'RELEASED', '2026-12-17 14:05+03', '2026-12-20 20:30+03', '2026-12-17 14:01+03'),
    (p5, b_1_selin,  u_selin, 25000, 'demo-sunum-payment-05', 'demo-sunum-item-05', '00000311-0000-4000-8000-000000000005', 'HELD',     '2026-12-21 10:05+03', NULL, '2026-12-21 10:01+03'),
    (p6, b_1_bora,   u_bora,  25000, 'demo-sunum-payment-06', 'demo-sunum-item-06', '00000311-0000-4000-8000-000000000006', 'HELD',     '2026-12-21 11:05+03', NULL, '2026-12-21 11:01+03'),
    (p7, b_2_bora,   u_bora,  30000, 'demo-sunum-payment-07', 'demo-sunum-item-07', '00000311-0000-4000-8000-000000000007', 'HELD',     '2026-12-22 09:05+03', NULL, '2026-12-22 09:01+03'),
    (p8, b_3_selin,  u_selin, 30000, 'demo-sunum-payment-08', 'demo-sunum-item-08', '00000311-0000-4000-8000-000000000008', 'HELD',     '2026-12-22 10:05+03', NULL, '2026-12-22 10:01+03');

  -- ─────────────── Ledger (append-only; balances match every payment) ───────────────
  INSERT INTO payment_ledger (payment_id, event_type, amount_minor, created_at)
  SELECT id, 'PAYMENT'::ledger_event_type, amount_minor, held_at FROM payments WHERE id IN (p1, p2, p3, p4, p5, p6, p7, p8)
  UNION ALL
  SELECT id, 'HOLD'::ledger_event_type, amount_minor, held_at FROM payments WHERE id IN (p1, p2, p3, p4, p5, p6, p7, p8)
  UNION ALL
  SELECT id, 'RELEASE'::ledger_event_type, amount_minor, released_at FROM payments WHERE id IN (p1, p2, p3, p4);

  -- ─────────────── Ratings (both sides submitted → revealed on profiles) ───────────────
  INSERT INTO ride_ratings (booking_id, direction, score, review, created_at) VALUES
    (b_p1_selin, 'PASSENGER_TO_DRIVER', 5, 'Çok rahat ve dakik bir yolculuktu, teşekkürler!',   '2026-12-13 18:00+03'),
    (b_p1_selin, 'DRIVER_TO_PASSENGER', 5, 'Dakik ve iletişimi çok iyi bir yolcu.',              '2026-12-13 19:00+03'),
    (b_p1_bora,  'PASSENGER_TO_DRIVER', 4, 'Güzel yolculuk, mola biraz uzun sürdü.',             '2026-12-13 20:00+03'),
    (b_p1_bora,  'DRIVER_TO_PASSENGER', 5, 'Sorunsuz bir yolculuktu.',                           '2026-12-13 21:00+03'),
    (b_p2_emre,  'PASSENGER_TO_DRIVER', 5, 'Kampüsten tam saatinde çıktık.',                     '2026-12-20 21:00+03'),
    (b_p2_emre,  'DRIVER_TO_PASSENGER', 4, 'Beş dakika geç kaldı ama haber verdi.',              '2026-12-20 21:30+03');

  -- ─────────────── Housing listings ───────────────
  INSERT INTO housing_listings (id, author_id, district_id, listing_type, title, description, contact_details, status, created_at) VALUES
    (h_kerem, u_kerem, d_sariyer,  'HAVE_ROOM', 'Maslak''ta 2+1 evde boş oda',            'Kampüse yürüme mesafesinde, eşyalı oda. Aylık 9.000 TL, faturalar dahil.', 'kerem.demo@itu.edu.tr', 'ACTIVE', '2026-12-18 10:00+03'),
    (h_gizem, u_gizem, d_sariyer,  'HAVE_ROOM', 'Rumelihisarüstü''nde oda, kampüse 10 dk', 'Sessiz öğrenci evi, ocak ayında boşalıyor. Kız ev arkadaşı tercih edilir.', 'gizem.demo@itu.edu.tr', 'ACTIVE', '2026-12-19 12:00+03'),
    (h_emre,  u_emre,  d_sariyer,  'NEED_ROOM', 'Şubat''tan itibaren Sarıyer''de oda arıyorum', 'Bütçem 8.000 TL. Sigara içmeyen, düzenli bir ev arkadaşıyım.',       'emre.demo@itu.edu.tr',  'ACTIVE', '2026-12-20 15:00+03'),
    (h_bora,  u_bora,  d_besiktas, 'HAVE_ROOM', 'Beşiktaş merkezde tek kişilik oda',       'Metrobüse 5 dakika, vapura 10 dakika. Aylık 10.500 TL.',                  NULL,                    'ACTIVE', '2026-12-21 18:00+03'),
    (h_ece,   u_ece,   d_kadikoy,  'NEED_ROOM', 'Kadıköy''de paylaşımlı ev arıyorum',      'Bahar dönemi için Moda veya Yeldeğirmeni civarında oda arıyorum.',        'ece.demo@itu.edu.tr',   'ACTIVE', '2026-12-22 20:00+03');

  -- ─────────────── Forum ───────────────
  INSERT INTO forum_posts (id, author_id, kind, parent_post_id, category_id, title, body, created_at) VALUES
    (f_q_cafeteria, u_emre,  'QUESTION', NULL, c_cafeteria, 'Yemekhane cumartesi günleri açık mı?', 'Hafta sonu kampüste kalıyorum. Ayazağa yemekhanesi cumartesi öğle servisi veriyor mu?', '2026-12-19 11:00+03'),
    (f_a_cafe_1,    u_selin, 'ANSWER', f_q_cafeteria, NULL, NULL, 'Cumartesi 12.00–14.00 arası merkezi yemekhane açık, pazar kapalı.', '2026-12-19 12:30+03'),
    (f_a_cafe_2,    u_kerem, 'ANSWER', f_q_cafeteria, NULL, NULL, 'Öğrenci kartıyla giriliyor, menü haftalık duyuruda var.',          '2026-12-19 13:10+03'),
    (f_q_course,    u_bora,  'QUESTION', NULL, c_course, 'BLG 411E proje demosu için tavsiyeler', 'Demo öncesi hangi senaryoları öne çıkarmalıyız? Deneyimi olan var mı?', '2026-12-20 10:00+03'),
    (f_a_course,    u_ozan,  'ANSWER', f_q_course, NULL, NULL, 'Ana akışları uçtan uca gösterin, test verisini önceden hazırlayın.', '2026-12-20 11:00+03'),
    (f_q_transport, u_melis, 'QUESTION', NULL, c_transport, 'Ayazağa''dan Kadıköy''e akşam en hızlı nasıl gidilir?', 'Akşam 18.00 civarı çıkıyorum, metro mu metrobüs mü daha hızlı?', '2026-12-21 09:00+03'),
    (f_a_transport, u_kerem, 'ANSWER', f_q_transport, NULL, NULL, 'M2 ile Yenikapı, oradan Marmaray ile Ayrılık Çeşmesi en hızlısı.', '2026-12-21 09:40+03'),
    (f_q_campus,    u_gizem, 'QUESTION', NULL, c_campus, 'Final haftasında kütüphane 24 saat açık mı?', 'Mustafa İnan Kütüphanesi final haftasında gece de açık oluyor mu?', '2026-12-22 16:00+03');

  -- ─────────────── Notifications ───────────────
  INSERT INTO notifications (id, recipient_id, kind, payload, read_at, created_at) VALUES
    ('00000309-0000-4000-8000-000000000001', u_kerem, 'PAYMENT',       jsonb_build_object('text', 'Ankara – İstanbul yolculuğuna ait ödeme hesabınıza aktarıldı.', 'link', '/yolculuklar/' || t_p1), '2026-12-14 09:00+03', '2026-12-13 16:00+03'),
    ('00000309-0000-4000-8000-000000000002', u_kerem, 'BOOKING',       jsonb_build_object('text', 'İstanbul – Ankara yolculuğunuzda bir yolcu koltuğu kesinleşti.', 'link', '/yolculuklar/' || t_3), NULL, '2026-12-22 10:05+03'),
    ('00000309-0000-4000-8000-000000000003', u_selin, 'RIDE_REMINDER', jsonb_build_object('text', 'İstanbul – Eskişehir yolculuğunuz bittiyse "yolculuk bitti" olarak işaretleyin.', 'link', '/yolculuklar/rezervasyonlarim'), NULL, '2026-12-24 20:00+03'),
    ('00000309-0000-4000-8000-000000000004', u_emre,  'FORUM_REPLY',   jsonb_build_object('text', 'Sorunuza yeni bir yanıt geldi.', 'link', '/forum/' || f_q_cafeteria), NULL, '2026-12-19 12:30+03'),
    ('00000309-0000-4000-8000-000000000005', u_ece,   'FUNDING',       jsonb_build_object('text', 'Askıda bilet desteğiniz onaylandı; koltuğunuz güvence altında.', 'link', '/yolculuklar/rezervasyonlarim'), '2026-12-17 15:00+03', '2026-12-17 14:05+03'),
    ('00000309-0000-4000-8000-000000000006', u_ozan,  'FUNDING',       jsonb_build_object('text', 'Bir öğrencinin askıda bilet talebine desteğiniz tamamlandı. Dayanışmanız için teşekkürler.', 'link', '/askida-bilet'), '2026-12-17 15:00+03', '2026-12-17 14:05+03'),
    ('00000309-0000-4000-8000-000000000007', u_bora,  'PAYMENT',       jsonb_build_object('text', 'İstanbul – Ankara yolculuğu ödemeniz alındı ve rezervasyonunuz onaylandı.', 'link', '/yolculuklar/rezervasyonlarim'), NULL, '2026-12-22 09:05+03');

  -- ─────────────── Moderation queue ───────────────
  INSERT INTO moderation_cases (id, source, reporter_id, target_housing_id, target_post_id, reason, status, reviewed_by, resolution, resolution_note, resolved_at, created_at) VALUES
    ('00000310-0000-4000-8000-000000000001', 'USER', u_selin, h_bora, NULL, 'İlandaki fiyat bilgisi yanıltıcı görünüyor.', 'ACTIVE', NULL, NULL, NULL, NULL, '2026-12-23 10:00+03'),
    ('00000310-0000-4000-8000-000000000002', 'USER', u_bora,  NULL, f_a_course, 'Spam şüphesi.', 'SOLVED', u_gizem, 'DISMISSED', 'Topluluk kurallarına uygun içerik.', '2026-12-22 12:00+03', '2026-12-21 18:00+03');

  RAISE NOTICE 'demo_data: inserted';
END
$$;
