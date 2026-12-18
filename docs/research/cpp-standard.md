# Newest C++ standard every target's compiler supports

Research for the ticket "Newest C++ standard every target's compiler supports" (map: "Move the LANcade server to C++ so a microcontroller can host it"). Findings as of 2026-12-18.

## Answer

**C++23** (`-std=c++23`, CMake `CMAKE_CXX_STANDARD 23`). Every toolchain accepts it and implements almost all of its language features. The C++23 *library* is only partly usable. Two things set most of the limits:

- **Android NDK r27b** (27.1.12297006): Clang 18.0.2 and a pre-release LLVM 18 libc++. Expo SDK 54 uses it, and so does every later SDK up to 58 [1][2]. It lacks `std::flat_map`, `move_only_function`, `generator`, most of the new range views, and floating-point `from_chars`. `std::jthread` needs `-fexperimental-library`.
- **iOS deployment target 15.1**, which React Native 0.81 and Expo SDK 54 use by default [3]. Apple's libc++ marks floating-point `std::to_chars` as available from iOS 16.3. Every `std::format`/`std::print` call depends on it, so **`<format>` and `<print>` don't compile below iOS 16.3** [4][5]. The Xcode version doesn't matter here. The deployment target does.

The microcontroller's GCC adds a few more gaps. GCC 14 and 15 lack `ranges::starts_with` and `std::mdspan`. GCC 14 (ESP-IDF v5.5) also lacks range formatting.

C++26 mode (`-std=c++2c`) is accepted everywhere. However, it adds only three features that every target supports (`_` placeholders, `static_assert` with a computed message, `constexpr` cast from `void*`), and its library additions are almost absent from NDK r27b. That doesn't justify an experimental language mode.

## The toolchains

| Target | Toolchain that sets the floor | Compiler | Standard library | Default `-std` |
|---|---|---|---|---|
| Android (Expo SDK 54, RN 0.81.5) | NDK r27b, 27.1.12297006 [1][2] | Android Clang 18.0.2, `based on r522817b` (checked locally) | libc++ `_LIBCPP_VERSION 180000`, a pre-release LLVM 18 snapshot (checked locally) | Clang's default; set it in CMake [6] |
| iOS device and simulator (EAS, SDK 54) | Image `macos-sequoia-15.6-xcode-26.0`, alias `sdk-54` [1]. The App Store requires Xcode 26 or later since 2026-04-28 [7] | Apple Clang from Xcode 26.0. Its C++ front end has the features Xcode 16.3 added: deducing `this`, pack indexing and more [8] | Apple libc++, at the LLVM 20 level (Xcode 26 adds `flat_map` and lifts the `jthread` experimental flag) [9]. Limited by the deployment target, 15.1 [3] | gnu++14 for Apple Clang [8] |
| Linux x86_64 CI | `ubuntu-latest` = Ubuntu 26.04 [10] | GCC 13.4, 14.3, 15.2; Clang 20, 21, 22 [11] | libstdc++ | gnu++17 (GCC ≤15), gnu++20 (GCC 16) [12] |
| Linux x86_64 dev (this machine) | Ubuntu 24.04 | GCC 13.3 only (no Clang) | libstdc++ 13 | gnu++17 |
| ESP32 family | ESP-IDF v6.1.1 (latest stable), v5.5.x (maintained) [13] | GCC 15.2 (v6.1), GCC 14.4 (v5.5) [14] | libstdc++ on newlib | gnu++26 (v6.1) [15], gnu++23 (v5.5) [16] |
| Other microcontrollers | Zephyr SDK 1.0 [17]; Pico SDK with Arm GNU Toolchain 15.2.Rel1 [18] or Debian's `gcc-arm-none-eabi` 14.2 [19] | GCC 14.3 / 15.2 / 14.2 | libstdc++ on newlib | set by the project |
| Pi Zero 2 W (if it stays) | Raspberry Pi OS, if based on Debian trixie | GCC 14.2 [20] | libstdc++ 14 | gnu++17 |

GCC 13 isn't a floor anywhere except this dev machine, which lacks `<print>`, `ranges::to` and range formatting (tested). Building here needs `g++-14` from the Ubuntu archive, or a newer toolchain. Clang alone isn't enough, because on Ubuntu it uses GCC's libstdc++.

## C++23 language features

Every target compiles these: deducing `this` (Clang 18, GCC 14, Xcode 16.3+) [8][21], `if consteval`, multidimensional `operator[]`, `static operator()` and `static operator[]`, `auto(x)`, `#elifdef`, the `uz` suffix, attributes on lambdas, `static constexpr` in `constexpr` functions, `consteval` propagation and simpler implicit move [21]. Deducing `this` was compiled with NDK r27b.

These are missing on at least one target [21]:

| Feature | Missing on |
|---|---|
| Lifetime extension of temporaries in range-`for` initialisers (P2718) | NDK Clang 18, GCC 14. `for (int x : make().items())` compiles without a warning and dangles (tested on NDK r27b) |
| `[[assume]]` | NDK Clang 18 ignores it with a warning (tested) |
| Full relaxed `constexpr` (P2448) | NDK Clang 18 (partial) |
| Unknown references in constant expressions (P2280) | NDK Clang 18 |
| CTAD from inherited constructors, extended floating-point types | every Clang |

## C++23 library features

Results for NDK r27b come from compiling each feature with NDK r27b's `clang++ --target=aarch64-linux-android24 -std=c++23`. Results for iOS come from the Xcode release notes [8][9], libc++'s availability markup [4][5] and cppreference [21]. Results for GCC come from cppreference [21] and the GCC release notes [22][23][12].

| Feature | NDK r27b | iOS, Xcode 26, target 15.1 | GCC 14 (ESP-IDF 5.5, Zephyr, Debian) | GCC 15 (ESP-IDF 6.1, Arm 15.2, CI) |
|---|---|---|---|---|
| `std::expected` and monadic `optional`/`expected` | yes | yes | yes | yes |
| `std::format`, `std::print`, `std::println` | yes | **no below iOS 16.3** | yes | yes |
| Formatting ranges, for example `format("{}", vec)` | yes | no below 16.3 | **no** (GCC 15) | yes |
| `ranges::to`, `views::zip`, `chunk_by`, `as_rvalue`, `repeat`, `ranges::contains`, `fold_left` | yes | yes | yes | yes |
| `ranges::starts_with` / `ends_with` | yes | yes | **no** (GCC 16) | **no** |
| `views::enumerate`, `chunk`, `slide`, `stride`, `adjacent`, `cartesian_product`, `join_with`; `ranges::find_last`, `ranges::iota` | **no** | mostly no (`find_last` yes) | yes | yes |
| `std::mdspan` | yes | yes | **no** (GCC 16) | **no** |
| `std::flat_map` | **no** | yes | **no** | yes |
| `std::flat_set` | **no** | **no** (libc++ 21) | **no** | yes |
| `std::move_only_function` | **no** | **no** | yes | yes |
| `std::generator` | **no** | **no** | yes | yes |
| `std::jthread`, `std::stop_token` | only with `-fexperimental-library` | yes | yes (ESP-IDF: see below) | yes |
| `std::out_ptr` | **no** | yes | yes | yes |
| Floating-point `std::to_chars` | yes | **no below iOS 16.3** | yes | yes |
| Floating-point `std::from_chars` | **no** (libc++ 20) | **no** (needs iOS 26) [5] | yes | yes |
| `std::byteswap`, `to_underlying`, `unreachable`, `string::contains`, `resize_and_overwrite`, `constexpr unique_ptr` | yes | yes | yes | yes |
| `std::stacktrace` | no | no | needs `-lstdc++exp`; not useful on bare metal | same |
| `import std`, named modules | no (NDK ships no `std.cppm`) | no | no | experimental (`-fmodules`, still experimental in GCC 16) [12] |

**Usable on every target:** `std::expected`, `ranges::to` and the views in the "yes" rows, the small utilities above, and everything from C++20 (concepts, coroutines, `std::span`, `source_location`, `<bit>`, three-way comparison). `std::format` and `std::print` are also usable if the iOS deployment target is at least 16.3 (see below).

**Missing on at least one target:** `flat_map`/`flat_set`, `move_only_function`, `generator`, `mdspan`, `jthread` (without the experimental flag), `ranges::starts_with`, `enumerate`/`chunk`/`slide`/`stride`/`join_with`, range formatting (if ESP-IDF v5.5 is used), floating-point `from_chars`, `stacktrace`, modules.

## C++26

Every target accepts `-std=c++2c` (NDK r27b tested; GCC 14+ [24]; Xcode 16.3 lists C++26 features [8]). GCC calls both C++23 and C++26 support experimental [24].

- **Language, on every target:** placeholder `_` variables (Clang 18, GCC 14), `static_assert` with a computed message (Clang 17, GCC 14) and `constexpr` cast from `void*` (Clang 17, GCC 14) [25].
- **Language, missing on NDK Clang 18:** pack indexing, `= delete("reason")`, `#embed` (all Clang 19), `constexpr` placement new and variadic friends (Clang 20). GCC 14 lacks pack indexing and `= delete("reason")` (GCC 15). Contracts, reflection and expansion statements are in GCC 16 only [25][12].
- **Library:** essentially none in common. NDK r27b lacks saturation arithmetic and `string + string_view`, even though LLVM 18.1 has the first (tested). `inplace_vector`, `function_ref`, `std::execution`, `<simd>` and `<debugging>` are GCC 16 or nowhere [25].

## Traps for the port

- **iOS and `std::format`.** libc++ visits every argument type when it formats, including `double`. So even `std::format("room {}", 1)` instantiates the floating-point `to_chars`, which carries `availability(ios, strict, introduced=16.3)` [4][5]. Compiling NDK r27b's libc++ 18 headers with Apple's availability markup switched on and `--target=arm64-apple-ios15.1` gives `'to_chars' is unavailable: introduced in iOS 16.3`. At `ios16.3` the same code compiles. This is an emulation, because no Mac is available. LLVM 20's source has the same markup and code path [5]. Three ways out:
  1. Raise the app's deployment target to 16.4 through `ios.deploymentTarget`. The generated Podfile reads `podfile_properties['ios.deploymentTarget'] || '15.1'`. iOS 15 devices then can't install the app.
  2. Upgrade Expo: SDK 56 and later need iOS 16.4+ anyway [26].
  3. Use {fmt}, which formats floats itself.
  `std::print` needs iOS 18 to detect a terminal, but below that it falls back to plain output rather than failing [5].
- **iOS and `std::pmr`.** It needs iOS 17, but libc++ doesn't mark it, so it fails when the app loads, not when it compiles [5].
- **Same NDK as the app.** The server library must be built with the app's NDK r27b and libc++. The NDK guide says to "use not only the same STL as your dependencies but also the same version of the NDK whenever possible" [6]. EAS keeps r27b for SDK 54 to 58 [1], so this floor won't rise with Expo upgrades.
- **16 KB pages on Android.** NDK r27 needs `ANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON` in CMake to build for 16 KB pages. r28 makes it the default [27].
- **React Native compiles at C++20.** RN 0.81 builds its own code with `-std=c++20` (`react-native-flags.cmake`, CocoaPods `cxx_language_standard`), and so does `expo-modules-core`. A server header that the native-module glue includes must either stay valid C++20, or the glue must compile as C++23 too.
- **ESP-IDF defaults.** Exceptions and RTTI are off by default (`CONFIG_COMPILER_CXX_EXCEPTIONS`, `CONFIG_COMPILER_CXX_RTTI`) [15]. `std::jthread`'s destructor is safe only from pthread- or `std::thread`-created tasks. `<iostream>` adds about 200 kB [15]. ESP-IDF v6.1 compiles components as gnu++26, so pin the server component to `-std=gnu++23` to match the other targets.

## Method

- **Compiled locally:** the NDK r27b installed at `~/Android/sdk/ndk/27.1.12297006` (the exact build EAS uses). Each feature was compiled for `aarch64-linux-android24`, and the `__cpp_lib_*` macros were dumped for `-std=c++23` and `-std=c++2c`. The same probes ran on the dev machine's GCC 13.3.
- **Not compiled:** Apple Clang, ESP-IDF GCC, GCC 14/15 and Arm GNU. These columns come from release notes, libc++ source and cppreference. Before the libraries ticket closes, a one-file probe in CI on `macos-*` with Xcode 26.0 and on ESP-IDF v6.1 would confirm them.
- **Read locally:** the app's versions (`LANcade-react-native/package.json`, `node_modules/react-native/gradle/libs.versions.toml`, `ios/Podfile`, RN's `cocoapods/helpers.rb`).

## Sources

1. Expo, EAS Build server infrastructure (image tables, `sdk-54` aliases): https://docs.expo.dev/build-reference/infrastructure/
2. React Native 0.81.5 `gradle/libs.versions.toml` (`ndkVersion = "27.1.12297006"`) and Expo's `ExpoRootProjectPlugin.kt` default, both in the app's `node_modules`
3. React Native 0.81.5 `scripts/cocoapods/helpers.rb` (`min_ios_version_supported` 15.1, `min_xcode_version_supported` 16.1, `cxx_language_standard` c++20); app `ios/Podfile`
4. libc++ release/20.x `__configuration/availability.h`: https://github.com/llvm/llvm-project/blob/release/20.x/libcxx/include/__configuration/availability.h
5. libc++ main `__configuration/availability.h` (LLVM 20 → iOS 26.0, LLVM 18 → iOS 18.0), release/20.x `<print>` and `__charconv/to_chars_floating_point.h`: https://github.com/llvm/llvm-project/blob/main/libcxx/include/__configuration/availability.h, https://github.com/llvm/llvm-project/blob/release/20.x/libcxx/include/print
6. Android NDK, C++ library support: https://developer.android.com/ndk/guides/cpp-support
7. Apple, upcoming requirements (Xcode 26 / iOS 26 SDK since 2026-04-28): https://developer.apple.com/news/upcoming-requirements/
8. Xcode 16.3 release notes, "Apple Clang Compiler" and "C++ Standard Library": https://developer.apple.com/documentation/xcode-release-notes/xcode-16_3-release-notes
9. Xcode 26 release notes, "C++ Standard Library": https://developer.apple.com/documentation/xcode-release-notes/xcode-26-release-notes
10. actions/runner-images README (`ubuntu-latest` = Ubuntu 26.04): https://github.com/actions/runner-images
11. Ubuntu 26.04 runner image (image 20261129.15.1): https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2604-Readme.md
12. GCC 16 changes (C++20 default, C++20 no longer experimental, modules still experimental, `mdspan`): https://gcc.gnu.org/gcc-16/changes.html
13. ESP-IDF releases (v6.1.1 latest, 2026-11-16; v5.5.7, 2026-12-16): https://github.com/espressif/esp-idf/releases
14. ESP-IDF `tools/tools.json` on `release/v5.5` (`esp-14.4.0_20261030`), `release/v6.0` (`esp-15.3.0_20261030`), `release/v6.1` (`esp-15.2.0_20251204`): https://github.com/espressif/esp-idf/blob/release/v6.1/tools/tools.json
15. ESP-IDF v6.1.1, C++ support: https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-guides/cplusplus.html
16. ESP-IDF v5.5, C++ support: https://docs.espressif.com/projects/esp-idf/en/release-v5.5/esp32/api-guides/cplusplus.html
17. Zephyr SDK 1.0.0 release notes (GCC 14.3.0): https://github.com/zephyrproject-rtos/sdk-ng/releases/tag/v1.0.0
18. xPack note on Arm GNU Toolchain 15.2.Rel1 (17 Dec 2025, GCC 15.2.1): https://xpack-dev-tools.github.io/arm-none-eabi-gcc-xpack/blog/2026/03/03/arm-none-eabi-gcc-v15-2-1-1-1-released/; Pico SDK README: https://github.com/raspberrypi/pico-sdk
19. Debian trixie `gcc-arm-none-eabi` 14.2.rel1: https://packages.debian.org/trixie/gcc-arm-none-eabi
20. Debian trixie `g++` 14.2.0: https://packages.debian.org/trixie/g++
21. cppreference, C++23 compiler support (core and library tables): https://en.cppreference.com/w/cpp/compiler_support/23
22. GCC 14 changes: https://gcc.gnu.org/gcc-14/changes.html
23. GCC 15 changes: https://gcc.gnu.org/gcc-15/changes.html
24. GCC C++ standards support status: https://gcc.gnu.org/projects/cxx-status.html
25. cppreference, C++26 compiler support: https://en.cppreference.com/w/cpp/compiler_support/26
26. Expo SDK versions table (SDK 56–58: iOS 16.4+): https://docs.expo.dev/versions/latest/
27. NDK r27 and r28 changelogs: https://github.com/android/ndk/wiki/Changelog-r27, https://github.com/android/ndk/wiki/Changelog-r28
