#include "response-parser.hpp"

#include <llhttp.h>

#include <algorithm>
#include <cstddef>
#include <functional>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace lancade::http::testing {

std::string header(const Reply& reply, std::string_view name) {
  return std::string(find_field(reply.headers, name).value_or(""));
}

ResponseParser::ResponseParser(std::function<bool()> answers_head, std::size_t body_limit)
    : answers_head_(std::move(answers_head)), body_limit_(body_limit) {
  llhttp_init(&parser_, HTTP_RESPONSE, &settings());
  parser_.data = this;
}

ResponseParser& ResponseParser::of(llhttp_t* parser) {
  return *static_cast<ResponseParser*>(parser->data);
}

const llhttp_settings_t& ResponseParser::settings() {
  static const llhttp_settings_t settings = [] {
    llhttp_settings_t built{};
    llhttp_settings_init(&built);
    built.on_message_begin = [](llhttp_t* parser) {
      of(parser).in_response_ = true;
      return 0;
    };
    built.on_header_field = [](llhttp_t* parser, const char* at, std::size_t length) {
      of(parser).field_.append(at, length);
      return 0;
    };
    built.on_header_value = [](llhttp_t* parser, const char* at, std::size_t length) {
      of(parser).value_.append(at, length);
      return 0;
    };
    built.on_header_value_complete = [](llhttp_t* parser) {
      ResponseParser& state = of(parser);
      state.current_.headers.emplace_back(std::exchange(state.field_, {}),
                                          std::exchange(state.value_, {}));
      return 0;
    };
    // 1 tells llhttp the response has no body, as the answer to a HEAD has none.
    built.on_headers_complete = [](llhttp_t* parser) {
      ResponseParser& state = of(parser);
      state.current_.status = llhttp_get_status_code(parser);
      return state.answers_head_() ? 1 : 0;
    };
    built.on_body = [](llhttp_t* parser, const char* at, std::size_t length) {
      ResponseParser& state = of(parser);
      const std::size_t room =
          state.body_limit_ - std::min(state.body_limit_, state.current_.body.size());
      state.current_.body.append(at, std::min(length, room));
      return 0;
    };
    built.on_message_complete = [](llhttp_t* parser) {
      ResponseParser& state = of(parser);
      state.in_response_ = false;
      state.done_.push_back(std::exchange(state.current_, {}));
      return 0;
    };
    return built;
  }();
  return settings;
}

bool ResponseParser::parse(std::string_view bytes) {
  failed_ = failed_ || llhttp_execute(&parser_, bytes.data(), bytes.size()) != HPE_OK;
  return !failed_;
}

std::vector<Reply> ResponseParser::take() { return std::exchange(done_, {}); }

const Reply& ResponseParser::current() const { return current_; }

bool ResponseParser::in_response() const { return in_response_; }

}  // namespace lancade::http::testing
