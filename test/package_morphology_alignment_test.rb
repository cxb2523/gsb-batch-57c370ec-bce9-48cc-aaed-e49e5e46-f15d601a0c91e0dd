# frozen_string_literal: true

require_relative "test_helper"

# Pins the Ruby half of the package-cloud morphology contract that the JS
# runtime consumes: ArtModelBuilder shuffles packages and emits exactly one
# ten-integer morphology row per output package row, in the same order, with
# the row's final (orientation seed) knob equal to the package row's first
# column. The Explorer runtime treats row i as the only morphology for cloud
# i, so a shuffle or serialization misalignment would render the wrong family
# for a dependency; these tests lock the alignment across families and builds.
class PackageMorphologyAlignmentTest < Minitest::Test
  def test_each_output_package_keeps_its_aligned_ten_integer_morphology_row
    snapshot = multi_family_snapshot
    model = RubyLens::ArtModelBuilder.new(seed: 202_612_07).build(snapshot)

    package_rows = model.fetch("packages")
    morphology_rows = model.fetch("packageMorphologies")
    package_names = model.fetch("packageNames")

    assert_equal(package_rows.length, morphology_rows.length)
    assert_equal(package_rows.length, package_names.length)

    package_rows.each_with_index do |package_row, index|
      row = morphology_rows.fetch(index)

      assert_equal(10, row.length, "morphology row #{index} must be family plus nine knobs")
      assert(row.all? { |value| value.is_a?(Integer) }, "morphology row #{index} must be all integers")
      assert_includes(0..4, row.fetch(0))
      # The builder draws the package phase seed once and stores it both as
      # packages[i][0] and as the classifier row's final knob (orientation seed).
      assert_equal(package_row.fetch(0), row.fetch(9), "row #{index} seed must align with its package row")

      # Re-run the shared classifier on the original snapshot package that
      # landed at this output position (names survive the shuffle) with the
      # stored seed. The emitted row must match exactly: output index i
      # consumes only package i's data.
      original_package = snapshot.fetch("packages").find do |package|
        package.fetch("name") == package_names.fetch(index)
      end
      expected = RubyLens::MorphologyClassifier.new(
        package: original_package,
        phase_seed: package_row.fetch(0),
      ).call
      assert_equal(
        [expected.fetch("family"), *expected.fetch("knobs")],
        row,
        "row #{index} must be the classifier row for #{package_names.fetch(index)}",
      )
    end
  end

  def test_alignment_and_rows_are_deterministic_across_builds
    snapshot = multi_family_snapshot
    first = RubyLens::ArtModelBuilder.new(seed: 42).build(snapshot)
    second = RubyLens::ArtModelBuilder.new(seed: 42).build(Marshal.load(Marshal.dump(snapshot)))

    assert_equal(first.fetch("packages"), second.fetch("packages"))
    assert_equal(first.fetch("packageMorphologies"), second.fetch("packageMorphologies"))
    assert_equal(first, second)
  end

  def test_classifier_package_rows_keep_the_ten_integer_schema_for_every_family
    # Directly pins the row schema the frontend decodes, using the same
    # deterministic package inputs as the classifier suite.
    cases = [
      [12, [1, 0, 8, 1], 77, 4],
      [30, [0, 0, 30, 0], 1234, 0],
      [30, [0, 1, 30, 0], 1234, 1],
      [100, [0, 0, 20, 20], 4321, 2],
      [100, [0, 0, 0, 10], 1234, 3],
    ]

    cases.each do |size, counts, phase_seed, family|
      package = {
        "name" => "schema-gem-#{family}",
        "role" => 1,
        "location" => 1,
        "ruby_counts" => counts,
        "declarations" => Array.new(size) { [0, 0, 0, 0, 0, 0, 0] },
      }
      morphology = RubyLens::MorphologyClassifier.new(package: package, phase_seed: phase_seed).call
      row = [morphology.fetch("family"), *morphology.fetch("knobs")]

      assert_equal(10, row.length)
      assert(row.all?(Integer))
      assert_equal(family, row.fetch(0))
      assert_equal(phase_seed, row.fetch(9))
    end
  end

  def test_zero_construct_packages_emit_the_default_spiral_row_aligned_to_their_seed
    snapshot = {
      "project_name" => "Fallback Gems",
      "namespace_names" => [],
      "namespaces" => [],
      "category_stats" => { "core" => [0, 0, 0, 0], "tests" => [0, 0, 0, 0] },
      "dependency_signal_maxima" => [0, 0, 0, 0, 0, 0],
      "packages" => [
        {
          "name" => "empty-gem", "role" => 1, "location" => 1,
          "ruby_counts" => [0, 0, 0, 0], "declarations" => [],
        },
        {
          "name" => "zero-construct-gem", "role" => 1, "location" => 1,
          "ruby_counts" => [0, 0, 0, 0],
          "declarations" => Array.new(100) { [0, 0, 0, 0, 0, 0, 0] },
        },
      ],
      "warning_counts" => { "manifest" => 0, "index" => 0, "integrity" => 0 },
    }

    model = RubyLens::ArtModelBuilder.new(seed: 7).build(snapshot)
    rows = model.fetch("packageMorphologies")

    assert_equal(2, rows.length)
    model.fetch("packages").each_with_index do |package_row, index|
      row = rows.fetch(index)
      assert_equal(10, row.length)
      assert(row.all?(Integer))
      assert_equal(2, row.fetch(0), "zero-construct package #{index} falls back to default spiral")
      assert_equal([0, 240, 3, 105, 380, 0, 0, 0, package_row.fetch(0)], row.drop(1))
    end
  end

  private

  # Five packages sized and counted to reach all five classifier families, so
  # the alignment cross-check runs against distinct spiral/barred/elliptical/
  # lenticular/irregular rows rather than a single family.
  def multi_family_snapshot
    {
      "project_name" => "Multi Family",
      "namespace_names" => [],
      "namespaces" => [],
      "category_stats" => { "core" => [0, 0, 0, 0], "tests" => [0, 0, 0, 0] },
      "dependency_signal_maxima" => [1, 0, 0, 0, 0, 0],
      "packages" => [
        {
          "name" => "tiny-irr", "role" => 1, "location" => 1,
          "ruby_counts" => [1, 0, 8, 1],
          "declarations" => Array.new(12) { [0, 0, 0, 0, 0, 0, 0] },
        },
        {
          "name" => "smooth-ellipse", "role" => 0, "location" => 1,
          "ruby_counts" => [0, 0, 30, 0],
          "declarations" => Array.new(30) { [0, 0, 0, 0, 0, 0, 0] },
        },
        {
          "name" => "plain-lenticular", "role" => 1, "location" => 1,
          "ruby_counts" => [0, 1, 30, 0],
          "declarations" => Array.new(30) { [0, 0, 0, 0, 0, 0, 0] },
        },
        {
          "name" => "structured-spiral", "role" => 1, "location" => 1,
          "ruby_counts" => [0, 0, 20, 20],
          "declarations" => Array.new(100) { [0, 0, 0, 0, 0, 0, 0] },
        },
        {
          "name" => "concentrated-barred", "role" => 1, "location" => 1,
          "ruby_counts" => [0, 0, 0, 10],
          "declarations" => Array.new(100) { [0, 0, 0, 0, 0, 0, 0] },
        },
      ],
      "warning_counts" => { "manifest" => 0, "index" => 0, "integrity" => 0 },
    }
  end
end
