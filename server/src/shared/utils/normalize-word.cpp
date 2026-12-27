#include "shared/utils/normalize-word.hpp"

#include <string>
#include <string_view>

#include "shared/utils/js-string.hpp"

namespace lancade {

std::string normalize_word(std::string_view word) { return js_to_lower_case(js_trim(word)); }

std::string uppercase_word(std::string_view word) { return js_to_upper_case(js_trim(word)); }

}  // namespace lancade
