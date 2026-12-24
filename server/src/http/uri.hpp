// Percent-encoding and decoding, as the browser's and Node's `encodeURIComponent` and
// `decodeURIComponent` do them.
#pragma once

#include <optional>
#include <string>
#include <string_view>

namespace lancade::http {

/**
 * @brief Decodes `%XX` escapes as JavaScript's `decodeURIComponent` does. Other bytes are kept.
 * @param text The encoded text.
 * @return The decoded text, or nullopt when an escape is malformed or the escaped bytes aren't
 * UTF-8.
 */
[[nodiscard]] std::optional<std::string> decode_component(std::string_view text);

/**
 * @brief Encodes UTF-8 text as JavaScript's `encodeURIComponent` does: every byte as `%XX`
 * except letters, digits and `-_.!~*'()`.
 * @param text The text.
 * @return The encoded text.
 */
[[nodiscard]] std::string encode_component(std::string_view text);

}  // namespace lancade::http
