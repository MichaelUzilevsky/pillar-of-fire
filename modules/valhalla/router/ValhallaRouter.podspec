# The offline router itself: Valhalla 3.9.2, built by https://github.com/Rallista/valhalla-mobile (MIT).
# Kept apart from the Expo module so its C++ headers never mix with React Native's.
Pod::Spec.new do |s|
  s.name         = 'ValhallaRouter'
  s.version      = '0.6.6'
  s.summary      = 'Valhalla routing engine for iOS'
  s.homepage     = 'https://github.com/Rallista/valhalla-mobile'
  s.license      = { :type => 'MIT', :file => 'LICENSE.md' }
  s.author       = 'Rallista'
  s.platforms    = { :ios => '16.4' }
  s.source       = { :git => 'https://github.com/Rallista/valhalla-mobile.git', :tag => s.version.to_s }
  s.static_framework = true

  unless File.exist?(File.join(__dir__, 'vendor', 'valhalla-wrapper.xcframework'))
    raise 'The offline router has not been downloaded. Run: npm run fetch-router'
  end

  s.source_files        = 'ValhallaWrapper.{h,mm}'
  s.public_header_files = 'ValhallaWrapper.h'
  s.vendored_frameworks = 'vendor/valhalla-wrapper.xcframework'
  s.resource_bundles    = { 'PillarOfFireValhallaData' => ['default.json', 'tzdata'] }
  s.libraries           = 'z', 'c++'
  s.frameworks          = 'Foundation'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'CLANG_CXX_LANGUAGE_STANDARD' => 'c++20',
    'CLANG_WARN_QUOTED_INCLUDE_IN_FRAMEWORK_HEADER' => 'NO',
    'HEADER_SEARCH_PATHS' => '$(inherited) "${PODS_TARGET_SRCROOT}/vendor/valhalla-wrapper.xcframework/ios-arm64/Headers"'
  }
end
