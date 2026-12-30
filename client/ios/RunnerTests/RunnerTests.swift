import XCTest
@testable import Runner

final class RunnerTests: XCTestCase {
  let page = URL(string: "https://my-ear.example/?player=1#lessons")!

  func testReplyIsDataForTheChosenDictionaryOnly() throws {
    let target = URL(string: "https://my-ear.example/?player=1#dictionary")!
    let other = URL(string: "https://other.example/?player=1#dictionary")!
    let text = "पानी 'please' " + String(UnicodeScalar(34)) + " पानी"
    let script = try XCTUnwrap(LessonNavigation.replyScript(text, destination: target, page: target))
    let encoded = script.dropFirst("dictionary(".count).dropLast("[0])".count)
    XCTAssertEqual(try JSONDecoder().decode([String].self, from: Data(encoded.utf8)), [text])
    XCTAssertNil(LessonNavigation.replyScript(text, destination: other, page: target))
    XCTAssertNil(LessonNavigation.replyScript(text, destination: page, page: page))
  }

  func testInlineVideoStaysInFrame() {
    let embed = URL(string: "https://www.youtube-nocookie.com/embed/lesson")!
    XCTAssertTrue(LessonNavigation.allows(embed, mainFrame: false, page: page))
    XCTAssertFalse(LessonNavigation.allows(embed, mainFrame: true, page: page))
    XCTAssertFalse(LessonNavigation.allows(URL(string: "tel:112")!, mainFrame: false, page: page))
  }

  func testOnlyPlayerPagesOnConfiguredServer() {
    XCTAssertTrue(LessonNavigation.validPage(page))
    XCTAssertTrue(LessonNavigation.allows(URL(string: "https://my-ear.example/?player=1#dictionary")!,
                                          mainFrame: true, page: page))
    for address in ["http://my-ear.example/?player=1#lessons",
                    "https://user@my-ear.example/?player=1#lessons",
                    "https://my-ear.example:8000/?player=1#lessons",
                    "https://my-ear.example/?player=1#account",
                    "https://my-ear.example/admin?player=1#lessons",
                    "https://my-ear.example/?player=0#lessons"] {
      XCTAssertFalse(LessonNavigation.allows(URL(string: address)!, mainFrame: true, page: page), address)
    }
  }
}
